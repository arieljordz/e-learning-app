import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { signInAs, useTestDatabase } from '../../test/helpers.js';
import { AuditLog } from './auditLog.model.js';

useTestDatabase();
const app = createApp();

describe('audit log', () => {
  it('records security events without secrets and lists them for admins', async () => {
    const { user: admin, agent } = await signInAs(app, { role: 'admin' });
    await agent.post('/api/v1/users').send({
      firstName: 'New',
      lastName: 'Teacher',
      email: 'newteacher@example.test',
      role: 'teacher',
      password: 'temporary-password-9',
    });
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@example.test', password: 'whatever-123' });

    const stored = await AuditLog.find().lean();
    expect(stored.map((e) => e.action).sort()).toEqual(
      ['auth.login', 'auth.login_failed', 'user.created'].sort(),
    );
    const serialized = JSON.stringify(stored);
    expect(serialized).not.toContain('temporary-password-9');
    expect(serialized).not.toContain('whatever-123');

    const res = await agent.get('/api/v1/audit-logs?limit=10');
    expect(res.status).toBe(200);
    expect(res.body.data.pagination.total).toBe(3);
    const [newest] = res.body.data.items;
    expect(newest.action).toBe('auth.login_failed');
    expect(newest.actor).toBeNull();

    const created = res.body.data.items.find((e) => e.action === 'user.created');
    expect(created.actor).toMatchObject({ id: String(admin._id), email: admin.email });
  });

  it('filters by action and validates filters', async () => {
    const { agent } = await signInAs(app, { role: 'admin' });
    await agent.post('/api/v1/auth/logout');
    const { agent: again } = await signInAs(app, { role: 'admin' });

    const res = await again.get('/api/v1/audit-logs?action=auth.logout');
    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBe(1);
    expect(res.body.data.items.every((e) => e.action === 'auth.logout')).toBe(true);

    expect((await again.get('/api/v1/audit-logs?action=drop.tables')).status).toBe(400);
    expect((await again.get('/api/v1/audit-logs?actorId=123')).status).toBe(400);
  });
});
