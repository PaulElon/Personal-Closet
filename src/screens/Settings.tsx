import { useEffect, useRef, useState } from 'react';
import { useApp, useTitle } from '../app/state';
import { IconDownload, IconShare, IconUpload } from '../components/Icons';
import { ConfirmSheet, Progress, ScreenHeader, Segmented } from '../components/ui';
import { BackupError, backupFileName, exportBackup, importBackup, type ImportResult } from '../lib/backup';
import { getDatabase, getSetting, setSetting } from '../lib/repo';
import { canShareFiles, downloadBlob, formatBytes, isIOS, isStandalone, shareFileNow } from '../lib/platform';
import { hasSampleItems, removeSampleCloset } from '../lib/sample';
import { checkForUpdate, useUpdate } from '../lib/updates';
import { requestPersistence, storageInfo, type StorageInfo } from '../lib/storage';

export function Settings() {
  useTitle('Settings');
  const { toast } = useApp();
  const [includeModels, setIncludeModels] = useState(true);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const update = useUpdate();
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<'latest' | 'found' | null>(null);
  // A finished backup waiting for the user's tap on "Share backup" (iOS needs a fresh tap to open the share sheet).
  const [prepared, setPrepared] = useState<{ file: File; summary: string } | null>(null);
  const [importProgress, setImportProgress] = useState<number | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [pendingImport, setPendingImport] = useState<File | null>(null);
  const [lastImport, setLastImport] = useState<ImportResult | null>(null);
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [autoBg, setAutoBg] = useState(false);
  const [samples, setSamples] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  const refresh = () => {
    void storageInfo().then(setStorage);
    void hasSampleItems().then(setSamples);
    void getSetting<string | null>('lastBackupAt', null).then(setLastBackup);
  };
  useEffect(() => {
    refresh();
    void getSetting('autoRemoveBg', false).then(setAutoBg);
  }, []);

  async function doExport() {
    setExportProgress(0);
    setPrepared(null);
    try {
      const { blob, manifest } = await exportBackup({ includeModels, appVersion: __APP_VERSION__, onProgress: setExportProgress });
      const file = new File([blob], backupFileName(), { type: 'application/zip' });
      const summary = `${manifest.counts.items} items, ${manifest.counts.outfits} outfits (${formatBytes(blob.size)})`;
      if (canShareFiles(file)) {
        setPrepared({ file, summary });
      } else {
        downloadBlob(blob, file.name);
        await setSetting('lastBackupAt', new Date().toISOString());
        toast(`Backup downloaded: ${summary}.`);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'The backup couldn’t be created.');
    } finally {
      setExportProgress(null);
      refresh();
    }
  }

  function sharePrepared() {
    if (!prepared) return;
    const { file } = prepared;
    // Called straight from the tap, before any await, so iOS allows the share sheet.
    void shareFileNow(file).then(async (result) => {
      if (result === 'cancelled') return;
      if (result === 'shared') {
        await setSetting('lastBackupAt', new Date().toISOString());
        toast('Backup shared. Keep it somewhere safe, like Files or iCloud Drive.');
      } else {
        downloadBlob(file, file.name);
        toast('The share sheet didn’t open, so the backup was downloaded instead. Check that it’s in Files › Downloads.');
      }
      setPrepared(null);
      refresh();
    });
  }

  async function doImport(file: File, mode: 'merge' | 'replace') {
    setImportProgress(0);
    setLastImport(null);
    try {
      const res = await importBackup(file, { mode, onProgress: setImportProgress });
      setLastImport(res);
      toast(mode === 'replace' ? 'Backup restored.' : 'Backup merged.');
    } catch (e) {
      toast(e instanceof BackupError ? e.message : 'That file couldn’t be imported.');
    } finally {
      setImportProgress(null);
      refresh();
    }
  }

  const showInstall = !isStandalone();

  return (
    <div className="screen">
      <ScreenHeader title="Settings" back="/people" />
      <div className="grid max-w-2xl gap-10">
        {showInstall && (
          <section className="grid gap-2">
            <h2 className="section-title">Install on iPhone and iPad</h2>
            <ol className="meta list-decimal space-y-1 pl-5 text-[15px]">
              <li>Open this page in Safari.</li>
              <li>
                Tap <IconShare size={16} className="inline -mt-1" /> Share, then <strong>Add to Home Screen</strong>.
              </li>
              <li>Open Personal Closet from your Home Screen. It runs full screen and works offline.</li>
            </ol>
            {!isIOS() && <p className="meta text-[14px]">On a computer, use your browser’s Install option in the address bar.</p>}
          </section>
        )}

        <section className="grid gap-3">
          <h2 className="section-title">Back up and move between devices</h2>
          <p className="meta text-[15px]">
            Each device keeps its own copy of the closet. Make a backup here, AirDrop or save it to Files, then import it on your other
            device. Importing merges: the newest version of every item, outfit and person wins, and nothing is duplicated.
          </p>
          {lastBackup && <p className="meta text-[14px]">Last backup: {new Date(lastBackup).toLocaleString()}</p>}
          <label className="flex items-center gap-3 text-[15px]">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-ink)]" checked={includeModels} onChange={(e) => setIncludeModels(e.target.checked)} />
            Include 3D models (larger file)
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => void doExport()} disabled={exportProgress !== null}>
              <IconDownload size={18} /> Make a backup
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => importInput.current?.click()} disabled={importProgress !== null}>
              <IconUpload size={18} /> Import a backup
            </button>
            <input
              ref={importInput}
              type="file"
              accept=".zip,application/zip"
              hidden
              data-testid="import-input"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) setPendingImport(f);
              }}
            />
          </div>
          {exportProgress !== null && <Progress value={exportProgress} label="Backup progress" />}
          {prepared && (
            <div className="grid gap-3 rounded-2xl bg-[var(--color-surface)] p-4" role="status">
              <p className="m-0 text-[15px]">
                <strong>Backup ready:</strong> {prepared.summary}. Share it to Files, iCloud Drive or AirDrop to keep it.
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" onClick={sharePrepared}>
                  <IconShare size={18} /> Share backup
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setPrepared(null)}>
                  Not now
                </button>
              </div>
            </div>
          )}
          {importProgress !== null && <Progress value={importProgress} label="Import progress" />}
          {lastImport && (
            <p className="meta text-[14px]" data-testid="import-result">
              {lastImport.added} added, {lastImport.updated} updated, {lastImport.unchanged} already up to date
              {lastImport.peopleMatchedByName ? `; matched ${lastImport.peopleMatchedByName} person by name` : ''}.
            </p>
          )}
        </section>

        <section className="grid gap-3">
          <h2 className="section-title">Photos</h2>
          <label className="flex items-start gap-3 text-[15px]">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 accent-[var(--color-ink)]"
              checked={autoBg}
              onChange={(e) => {
                setAutoBg(e.target.checked);
                void setSetting('autoRemoveBg', e.target.checked);
              }}
            />
            <span>
              Remove backgrounds automatically when adding photos
              <span className="meta block text-[13.5px]">
                Runs on this device. The first time downloads about 40 MB, then works offline. You can always undo it per item.
              </span>
            </span>
          </label>
        </section>

        <section className="grid gap-3">
          <h2 className="section-title">Storage</h2>
          {storage && (
            <p className="meta text-[15px]">
              Using {formatBytes(storage.usage)}
              {storage.quota ? ` of about ${formatBytes(storage.quota)} available to the app` : ''}.{' '}
              {storage.persisted ? 'Protected from automatic clean-up.' : 'Not yet protected from automatic clean-up.'}
            </p>
          )}
          {storage && !storage.persisted && (
            <button
              type="button"
              className="btn btn-secondary w-fit"
              onClick={async () => {
                const ok = await requestPersistence();
                toast(ok ? 'Storage protected.' : 'The browser declined. Installing to the Home Screen usually fixes this.');
                refresh();
              }}
            >
              Protect my data
            </button>
          )}
          {samples && (
            <button
              type="button"
              className="btn btn-secondary w-fit"
              onClick={async () => {
                const n = await removeSampleCloset();
                toast(`Removed ${n} sample items.`);
                refresh();
              }}
            >
              Remove sample items
            </button>
          )}
        </section>

        <section className="grid gap-3">
          <h2 className="section-title">Erase</h2>
          <p className="meta text-[15px]">Deletes every item, outfit, person and 3D model on this device. Make a backup first.</p>
          <button type="button" className="btn btn-danger w-fit" onClick={() => setConfirmErase(true)}>
            Erase this device
          </button>
        </section>

        <section className="grid gap-3">
          <h2 className="section-title">App version</h2>
          <p className="meta m-0 text-[15px]">
            Personal Closet {__APP_VERSION__}, built {new Date(__BUILD_TIME__).toLocaleDateString()}.{' '}
            {update.ready
              ? 'A new version is ready.'
              : checked === 'found'
                ? 'Downloading the new version…'
                : checked === 'latest'
                  ? 'This is the latest version.'
                  : ''}
          </p>
          {update.ready ? (
            <button type="button" className="btn btn-primary w-fit" onClick={update.reload}>
              Reload to update
            </button>
          ) : (
            update.canCheck && (
              <button
                type="button"
                className="btn btn-secondary w-fit"
                disabled={checking}
                onClick={async () => {
                  setChecking(true);
                  const found = await checkForUpdate();
                  setChecking(false);
                  setChecked(found ? 'found' : 'latest');
                }}
              >
                {checking ? 'Checking…' : 'Check for updates'}
              </button>
            )
          )}
          <p className="meta m-0 text-[13.5px]">Everything stays on your devices. Nothing is uploaded.</p>
        </section>
      </div>

      <ConfirmSheet
        open={!!pendingImport}
        title="Import backup"
        body={
          <div className="grid gap-4">
            <span>{pendingImport?.name}</span>
            <Segmented
              label="How to import"
              value={importMode}
              onChange={setImportMode}
              options={[
                { value: 'merge', label: 'Merge (recommended)' },
                { value: 'replace', label: 'Replace everything' }
              ]}
            />
            <span>
              {importMode === 'merge'
                ? 'Adds anything new and keeps the newest version of everything else.'
                : 'Replaces everything on this device with the backup. If the backup is damaged, nothing on this device changes.'}
            </span>
          </div>
        }
        confirmLabel={importMode === 'merge' ? 'Merge' : 'Replace'}
        danger={importMode === 'replace'}
        onClose={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) void doImport(pendingImport, importMode);
        }}
      />
      <ConfirmSheet
        open={confirmErase}
        title="Erase everything?"
        body="This can’t be undone. Your backups are not affected."
        confirmLabel="Erase"
        danger
        onClose={() => setConfirmErase(false)}
        onConfirm={async () => {
          const db = getDatabase();
          await db.transaction('rw', [db.people, db.items, db.outfits, db.wear, db.blobs, db.settings], async () => {
            await Promise.all([db.people.clear(), db.items.clear(), db.outfits.clear(), db.wear.clear(), db.blobs.clear(), db.settings.clear()]);
          });
          localStorage.removeItem('pc-active-person');
          sessionStorage.clear();
          window.location.hash = '#/';
        }}
      />
    </div>
  );
}
