import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listUsers } from '../../services/usersService.js';

/** Load a page of users for the given filters. */
export const useUsers = (params) => useApiQuery(listUsers, params);
