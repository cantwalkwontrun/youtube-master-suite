export function presentStorageFailure(document, error, openSuiteStorage) {
  // Never initialise with defaults or silently revert to page persistence.
  // A generic notice contains no saved values, keys, URLs or account details.
  const showStorageFailure = () => {
    if (!document.body || document.getElementById('ytms-storage-error')) return;
    const notice = document.createElement('div');
    notice.id = 'ytms-storage-error'; notice.setAttribute('role', 'alert');
    notice.textContent = 'YouTube Master Suite could not access Tampermonkey storage. Existing site settings were left unchanged. Check the script permissions or reinstall the saved rollback version.';
    notice.style.cssText = 'position:fixed;top:8px;left:8px;right:8px;z-index:2147483647;padding:12px;background:#321b1b;color:#fff;font:14px sans-serif;border:1px solid #b55;border-radius:6px';
    if (error?.code === 'storage-snapshot-missing') {
      const message = document.createElement('p');
      message.textContent = 'If you cleared this script’s Tampermonkey storage, you can start from defaults. Any protected settings that still exist take precedence.';
      const recover = document.createElement('button');
      recover.type = 'button'; recover.textContent = 'Prepare Suite defaults';
      recover.addEventListener('click', async event => {
        if (!event.isTrusted || recover.disabled) return;
        recover.disabled = true;
        try {
          const recovered = await openSuiteStorage(true);
          recovered.dispose();
          message.textContent = 'Storage is ready. The Suite will start the next time you load YouTube.';
          recover.remove();
        } catch {
          message.textContent = 'Storage recovery could not be confirmed. Check Tampermonkey storage and try again.';
          recover.disabled = false;
        }
      });
      notice.append(message, recover);
    }
    document.body.append(notice);
  };
  if (document.body) showStorageFailure();
  else document.addEventListener('DOMContentLoaded', showStorageFailure, { once: true });
}
