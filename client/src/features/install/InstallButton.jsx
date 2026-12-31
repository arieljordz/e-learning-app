import { useState } from 'react';
import { Download } from 'lucide-react';
import Dialog from '../../components/ui/Dialog.jsx';
import { buttonClass } from '../../components/ui/buttonClass.js';
import { promptInstall, useInstallMethod } from './installApp.js';

/**
 * Installs the site as an app; on iPhones and iPads it explains how. Shows
 * nothing where that isn't possible. Pass `className` to style it as a
 * navigation item, and `as` for an element around it, such as a list item.
 */
export default function InstallButton({ className, as: Wrapper }) {
  const method = useInstallMethod();
  const [showSteps, setShowSteps] = useState(false);
  if (!method) return null;

  const content = (
    <>
      <button
        type="button"
        aria-haspopup={method === 'share-menu' ? 'dialog' : undefined}
        onClick={() => (method === 'prompt' ? promptInstall() : setShowSteps(true))}
        className={className ?? buttonClass({ variant: 'ghost' })}
      >
        <Download aria-hidden="true" className="size-6 shrink-0" />
        Install app
      </button>
      {showSteps && (
        <Dialog open onClose={() => setShowSteps(false)} title="Install LearnHub" closeButton>
          <ol className="list-decimal space-y-2 pl-6 text-left text-base font-normal text-ink-700">
            <li>Open your browser’s Share menu.</li>
            <li>Choose “Add to Home Screen”. You may need to scroll down.</li>
            <li>Choose “Add”.</li>
          </ol>
        </Dialog>
      )}
    </>
  );
  return Wrapper ? <Wrapper>{content}</Wrapper> : content;
}
