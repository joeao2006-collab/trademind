import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../core/db/db'
import { exportDatabase, importDatabase } from '../../core/db/exportImport'
import { getExportStatus, markExported } from '../../core/db/persistence'
import { appDateTimeString, zonedDateString } from '../../core/domain/dates'

type Notice = { kind: 'ok' | 'error'; text: string } | null

/**
 * Export / import. Data lives only in this browser, so export is the only
 * backup. Import snapshots the current data first and refuses a downgrade.
 */
export function BackupPanel() {
  const { t } = useTranslation()
  const fileRef = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const status = useLiveQuery(() => getExportStatus(), [])

  const doExport = async () => {
    const doc = await exportDatabase(db)
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `trademind-${doc.exportedAt.slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    await markExported()
    setNotice({ kind: 'ok', text: t('settings.exported') })
  }

  const doImport = async (file: File) => {
    try {
      const text = await file.text()
      const doc = JSON.parse(text)

      // Snapshot the current database before replacing it.
      const snapshot = await exportDatabase(db)
      const snapBlob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' })
      const snapUrl = URL.createObjectURL(snapBlob)
      const a = document.createElement('a')
      a.href = snapUrl
      a.download = `trademind-before-import-${appDateTimeString(new Date()).replace(/[: ]/g, '-')}.json`
      a.click()
      URL.revokeObjectURL(snapUrl)

      const result = await importDatabase(db, doc)
      if (!result.ok) {
        setNotice({ kind: 'error', text: t(`settings.importError.${result.error ?? 'bad-format'}`) })
        return
      }
      setNotice({ kind: 'ok', text: t('settings.imported') })
    } catch {
      setNotice({ kind: 'error', text: t('settings.importError.bad-format') })
    }
  }

  return (
    <section className="space-y-3 rounded-lg bg-slate-900 p-4">
      <h3 className="text-sm font-medium text-slate-200">{t('settings.backup')}</h3>
      <p className="text-xs text-slate-500">{t('settings.exportReminder')}</p>

      {status && (
        <p className="text-xs text-slate-500">
          {status.lastExportAt
            ? t('settings.lastExported', { when: zonedDateString(new Date(status.lastExportAt)) })
            : t('settings.neverExported')}
        </p>
      )}
      {status?.stale && <p className="text-xs text-amber-400">{t('settings.exportStale')}</p>}

      <div className="flex gap-2">
        <button type="button" onClick={doExport} className="touch-target rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-200 hover:bg-slate-700">
          {t('actions.export')}
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="touch-target rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-200 hover:bg-slate-700">
          {t('actions.import')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void doImport(f)
            e.target.value = ''
          }}
        />
      </div>

      {notice && (
        <p className={`text-xs ${notice.kind === 'ok' ? 'text-emerald-400' : 'text-red-400'}`}>{notice.text}</p>
      )}
    </section>
  )
}
