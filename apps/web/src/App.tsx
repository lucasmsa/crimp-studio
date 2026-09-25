import { BrowserRouter } from 'react-router-dom'
import { AppRoutes } from './components/AppRoutes'
import { useThemeStore } from './stores/theme'

function App() {
  /* Read once so the stored choice is applied on any page, not only the ones
     that happen to show the toggle */
  useThemeStore((state) => state.theme)

  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
