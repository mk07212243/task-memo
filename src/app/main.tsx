import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './style.css'

const { backend } =
  import.meta.env.MODE === 'fake'
    ? await import('../backend/fake.ts')
    : await import('../backend/firebase.ts')

createRoot(document.getElementById('root')!).render(<App backend={backend} />)
