import { BrowserRouter, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import Division from './pages/Division'
import Feed from './pages/Feed'
import Fixture from './pages/Fixture'
import Ingresar from './pages/Ingresar'
import Login from './pages/Login'
import Planteles from './pages/Planteles'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/ingresar" element={<Ingresar />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<Feed />} />
            <Route path="/division" element={<Division />} />
            <Route path="/fixture" element={<Fixture />} />
            <Route path="/planteles" element={<Planteles />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
