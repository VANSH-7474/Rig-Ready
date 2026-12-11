
import { useState, useEffect } from 'react'
import './App.css'
import { supabase } from './supabaseClient'
import Login from './pages/login'
import Dashboard from './pages/dashboard'
import Vehicles from './pages/vehicles'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './protectedRoute'
import Navbar from './components/Navbar'
import Layout from './layout'
import FuelLogs from './pages/fuelLogs'
import ServiceLogs from './pages/ServiceLogs'
import TripPlanner from './pages/TripPlanner'
import Maintenance from './pages/Maintenance'

function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setSession(session)
        setLoading(false)
      }
    })

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return

      if (error) {
        console.error('Session error:', error.message)
      }

      setSession(data.session)
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  if (loading) {
    return <p>Loading...</p>
  }

  return (
    <BrowserRouter>
      <Navbar session={session} />

      <Routes>
        <Route
          path="/login"
          element={
            session ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <Layout>
                <Login session={session} />
              </Layout>
            )
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute session={session}>
              <Layout>
                <Dashboard session={session} />
              </Layout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/vehicles"
          element={
            <ProtectedRoute session={session}>
              <Layout>
                <Vehicles session={session} />
              </Layout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/FuelLogs"
          element={
            <ProtectedRoute session={session}>
              <Layout>
                <FuelLogs session={session} />
              </Layout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/ServiceLogs"
          element={
            <ProtectedRoute session={session}>
              <Layout>
                <ServiceLogs session={session} />
              </Layout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/maintenance"
          element={
            <ProtectedRoute session={session}>
              <Layout>
                <Maintenance session={session} />
              </Layout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/TripPlanner"
          element={
            <ProtectedRoute session={session}>
              <Layout>
                <TripPlanner session={session} />
              </Layout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/"
          element={
            session ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
      </Routes>
    </BrowserRouter>
  )
}

export default App
