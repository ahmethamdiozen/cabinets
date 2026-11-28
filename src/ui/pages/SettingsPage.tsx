import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS } from '../../domain/settings'
import type { Settings } from '../../domain/types'
import { getDefaultSettings, saveDefaultSettings } from '../../storage/repo'
import { SettingsForm } from '../components/SettingsForm'

export function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    getDefaultSettings().then(setSettings)
  }, [])

  if (!settings) return null
  const update = (fn: (s: Settings) => Settings) => {
    setSettings((cur) => (cur ? fn(cur) : cur))
    setSaved(false)
  }

  return (
    <>
      <h1>Varsayılan ayarlar</h1>
      <p className="note">Yeni açılan her proje bu ayarlarla başlar. Var olan projelerin ayarları kendi sayfalarındadır.</p>
      <SettingsForm value={settings} onChange={update} />
      <div className="actions">
        <button
          type="button"
          className="btn primary"
          onClick={async () => {
            await saveDefaultSettings(settings)
            setSaved(true)
          }}
        >
          Ayarları kaydet
        </button>
        <button type="button" className="btn" onClick={() => update(() => structuredClone(DEFAULT_SETTINGS))}>
          Fabrika ayarlarına dön
        </button>
        {saved && <span className="muted">Kaydedildi</span>}
      </div>
    </>
  )
}
