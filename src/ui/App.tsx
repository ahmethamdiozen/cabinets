import '@fontsource/barlow/400.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow/700.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import './styles.css'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { CutListEditorPage } from './pages/CutListEditorPage'
import { CutListsPage } from './pages/CutListsPage'
import { ProjectPage } from './pages/ProjectPage'
import { ProjectsPage } from './pages/ProjectsPage'
import { SettingsPage } from './pages/SettingsPage'

export default function App() {
  return (
    <HashRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<ProjectsPage />} />
          <Route path="/ayarlar" element={<SettingsPage />} />
          <Route path="/p/:id/*" element={<ProjectPage />} />
          <Route path="/kesim-listesi" element={<CutListsPage />} />
          <Route path="/kesim-listesi/:id" element={<CutListEditorPage />} />
          <Route path="*" element={<p className="empty">Sayfa bulunamadı.</p>} />
        </Routes>
      </Layout>
    </HashRouter>
  )
}
