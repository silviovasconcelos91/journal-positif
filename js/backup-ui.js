import { backupFilename, exportDue, parseBackup, serializeBackup } from './entries.js';

const $ = (id) => document.getElementById(id);

function download(file) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Returns false when the person closes the share sheet.
async function deliver(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error.name === 'AbortError') return false;
    }
  }
  download(file);
  return true;
}

// Returns a function that checks again whether the reminder is due.
export async function setupBackup({ store, onImported, showMessage }) {
  async function updateReminder() {
    const due = exportDue(await store.all(), await store.getLastExport(), new Date());
    $('backup-reminder').hidden = !due;
  }

  async function exportAll() {
    $('menu').open = false;
    $('export').disabled = true;
    try {
      const now = new Date();
      const json = serializeBackup({ entries: await store.all(), goals: await store.allGoals() }, now);
      const file = new File([json], backupFilename(now), { type: 'application/json' });
      if (!await deliver(file)) return;
      await store.setLastExport(now.getTime());
      await updateReminder();
      showMessage('Export terminé.');
    } catch {
      showMessage('Export impossible. Réessaie.');
    } finally {
      $('export').disabled = false;
    }
  }

  async function importFile() {
    const [file] = $('import-file').files;
    if (!file) return;
    $('menu').open = false;
    try {
      let incoming;
      try {
        incoming = parseBackup(await file.text());
      } catch {
        showMessage('Fichier invalide. Tes moments n\'ont pas changé.');
        return;
      }
      await store.importAll(incoming);
      await onImported();
      await updateReminder();
      showMessage('Import terminé.');
    } catch {
      showMessage('Import impossible. Réessaie.');
    } finally {
      $('import-file').value = ''; // lets the same file be chosen again
    }
  }

  $('export').addEventListener('click', exportAll);
  $('import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', importFile);
  await updateReminder();
  return updateReminder;
}
