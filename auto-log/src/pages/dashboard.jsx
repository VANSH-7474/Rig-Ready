
import { useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'

const initialData = {
  vehicles: [],
  fuelLogs: [],
  serviceLogs: [],
}

const formatCurrency = (value) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)

const formatDate = (value) => {
  if (!value) return 'No date set'

  const date = new Date(`${value}`.slice(0, 10) + 'T00:00:00')

  if (Number.isNaN(date.getTime())) return 'Invalid date'

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function Dashboard({ session }) {
  const [data, setData] = useState(initialData)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadDashboard() {
      if (!session?.user?.id) {
        setLoading(false)
        return
      }

      setLoading(true)
      setError('')

      try {
        const [vehiclesResult, fuelResult, serviceResult] =
          await Promise.all([
            supabase
              .from('vehicles')
              .select(
                'id, user_id, name, model, year, fuel_type, next_service_due_km, next_service_due_date'
              )
              .eq('user_id', session.user.id),

            supabase
              .from('fuel_logs')
              .select('id, vehicle_id, date, odometer, litres, cost')
              .order('date', { ascending: false }),

            supabase
              .from('service_logs')
              .select(
                'id, vehicle_id, date, odometer, description, cost, next_due_km, next_due_date'
              )
              .order('date', { ascending: false }),
          ])

        if (vehiclesResult.error) throw vehiclesResult.error
        if (fuelResult.error) throw fuelResult.error
        if (serviceResult.error) throw serviceResult.error

        if (active) {
          const vehicleIds = new Set(
            (vehiclesResult.data || []).map((vehicle) => vehicle.id)
          )

          setData({
            vehicles: vehiclesResult.data || [],
            fuelLogs: (fuelResult.data || []).filter((log) =>
              vehicleIds.has(log.vehicle_id)
            ),
            serviceLogs: (serviceResult.data || []).filter((log) =>
              vehicleIds.has(log.vehicle_id)
            ),
          })
        }
      } catch (err) {
        console.error('Dashboard loading error:', err)

        if (active) {
          setError('Could not load dashboard data. Please try again.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDashboard()

    return () => {
      active = false
    }
  }, [session?.user?.id])

  const fuelTotal = data.fuelLogs.reduce(
    (total, log) => total + (Number(log.cost) || 0),
    0
  )

  const serviceTotal = data.serviceLogs.reduce(
    (total, log) => total + (Number(log.cost) || 0),
    0
  )

  const vehicleNames = new Map(
    data.vehicles.map((vehicle) => [
      vehicle.id,
      [vehicle.name, vehicle.model].filter(Boolean).join(' '),
    ])
  )

  const activity = [
    ...data.fuelLogs.map((log) => ({
      id: `fuel-${log.id}`,
      type: 'Fuel',
      date: log.date,
      title: 'Fuel refill',
      vehicle: vehicleNames.get(log.vehicle_id) || 'Vehicle',
      detail: `${Number(log.litres) || 0} L`,
      cost: log.cost,
    })),
    ...data.serviceLogs.map((log) => ({
      id: `service-${log.id}`,
      type: 'Service',
      date: log.date,
      title: log.description || 'Vehicle service',
      vehicle: vehicleNames.get(log.vehicle_id) || 'Vehicle',
      detail: 'Maintenance',
      cost: log.cost,
    })),
  ]
    .sort((a, b) => {
      const dateA = a.date ? new Date(a.date).getTime() : 0
      const dateB = b.date ? new Date(b.date).getTime() : 0
      return dateB - dateA
    })
    .slice(0, 5)

  const reminders = [
    ...data.vehicles.map((vehicle) => ({
      id: `vehicle-${vehicle.id}`,
      vehicle: [vehicle.name, vehicle.model].filter(Boolean).join(' '),
      dueDate: vehicle.next_service_due_date,
      dueKm: vehicle.next_service_due_km,
      source: 'Vehicle',
    })),
    ...data.serviceLogs.map((log) => ({
      id: `service-${log.id}`,
      vehicle: vehicleNames.get(log.vehicle_id) || 'Vehicle',
      dueDate: log.next_due_date,
      dueKm: log.next_due_km,
      source: 'Service log',
    })),
  ].filter((item) => item.dueDate || item.dueKm != null)

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const upcomingReminders = reminders
    .map((item) => {
      const dueDate = item.dueDate
        ? new Date(`${item.dueDate}`.slice(0, 10) + 'T00:00:00')
        : null

      const daysUntil = dueDate
        ? Math.ceil((dueDate.getTime() - today.getTime()) / 86400000)
        : null

      return { ...item, daysUntil }
    })
    .filter(
      (item) =>
        item.daysUntil !== null &&
        !Number.isNaN(item.daysUntil) &&
        item.daysUntil <= 30
    )
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, 5)

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      {/* Header */}
      <header className="mb-8 flex flex-col justify-between gap-4 border-b border-neutral-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
            RIGREADY / OVERVIEW
          </p>

          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Your garage.
          </h1>

          <p className="mt-2 text-sm text-neutral-400">
            Your vehicles, expenses and maintenance at a glance.
          </p>
        </div>

        <div className="min-w-0 sm:text-right">
          <p className="text-xs uppercase tracking-wider text-neutral-500">
            Signed in as
          </p>
          <p className="mt-1 break-all text-sm text-neutral-300">
            {session?.user?.email || 'Your account'}
          </p>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-900/60 bg-red-950/20 px-4 py-3 text-sm text-red-300"
        >
          <span>{error}</span>
          <button
            onClick={() => window.location.reload()}
            className="font-medium underline underline-offset-4"
          >
            Retry
          </button>
        </div>
      )}

      {/* Stats */}
      <section className="mb-10">
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
            AT A GLANCE
          </p>
          <h2 className="mt-2 text-lg font-semibold text-white">
            Garage overview
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Vehicles"
            value={loading ? '—' : data.vehicles.length}
            description="Registered in your garage"
            icon="↗"
          />

          <StatCard
            label="Fuel expenses"
            value={loading ? '—' : formatCurrency(fuelTotal)}
            description={`${data.fuelLogs.length} recorded refills`}
            icon="↗"
          />

          <StatCard
            label="Service expenses"
            value={loading ? '—' : formatCurrency(serviceTotal)}
            description={`${data.serviceLogs.length} service records`}
            icon="↗"
          />

          <StatCard
            label="Total expenses"
            value={
              loading ? '—' : formatCurrency(fuelTotal + serviceTotal)
            }
            description="Fuel and maintenance combined"
            icon="↗"
          />
        </div>
      </section>

      {/* Activity and reminders */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-4 sm:p-6 lg:col-span-3">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
              LATEST RECORDS
            </p>
            <h2 className="mt-2 text-lg font-semibold text-white">
              Recent activity
            </h2>
          </div>

          {loading ? (
            <p className="py-6 text-sm text-neutral-500">
              Loading activity...
            </p>
          ) : activity.length === 0 ? (
            <div className="rounded-md border border-dashed border-neutral-800 px-4 py-8 text-center">
              <p className="text-sm text-neutral-300">
                No activity yet.
              </p>
              <p className="mt-1 text-sm text-neutral-500">
                Your fuel and service records will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-neutral-800">
              {activity.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-neutral-800 bg-neutral-900 text-xs font-semibold text-amber-400">
                      {item.type === 'Fuel' ? 'F' : 'S'}
                    </div>

                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-neutral-100">
                        {item.title}
                      </p>
                      <p className="mt-1 truncate text-xs text-neutral-500">
                        {item.vehicle} · {item.detail}
                      </p>
                      <p className="mt-1 text-xs text-neutral-500">
                        {formatDate(item.date)}
                      </p>
                    </div>
                  </div>

                  <p className="shrink-0 text-sm font-medium text-neutral-200">
                    {formatCurrency(item.cost)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-4 sm:p-6 lg:col-span-2">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
              KEEP AN EYE ON
            </p>
            <h2 className="mt-2 text-lg font-semibold text-white">
              Service reminders
            </h2>
          </div>

          {loading ? (
            <p className="py-6 text-sm text-neutral-500">
              Checking reminders...
            </p>
          ) : upcomingReminders.length === 0 ? (
            <div className="rounded-md border border-dashed border-neutral-800 px-4 py-8 text-center">
              <p className="text-sm text-neutral-300">
                No upcoming date-based reminders.
              </p>
              <p className="mt-1 text-xs leading-5 text-neutral-500">
                Add a service due date to a vehicle or service record to see
                reminders here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {upcomingReminders.map((item) => {
                const overdue = item.daysUntil < 0
                const dueToday = item.daysUntil === 0

                return (
                  <div
                    key={item.id}
                    className="rounded-md border border-neutral-800 bg-neutral-900/60 p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium text-neutral-100">
                        {item.vehicle || 'Vehicle'}
                      </p>

                      <span
                        className={`shrink-0 text-xs ${overdue || dueToday
                            ? 'text-amber-400'
                            : 'text-neutral-500'
                          }`}
                      >
                        {overdue
                          ? `${Math.abs(item.daysUntil)}d overdue`
                          : dueToday
                            ? 'Due today'
                            : `${item.daysUntil}d left`}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-neutral-400">
                      Due {formatDate(item.dueDate)}
                    </p>

                    {item.dueKm != null && (
                      <p className="mt-1 text-xs text-neutral-500">
                        Target: {Number(item.dueKm).toLocaleString('en-IN')} km
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-10 border-t border-neutral-800 pt-5">
        <p className="text-xs tracking-wide text-neutral-500">
          RIGREADY <span className="mx-2 text-neutral-700">/</span>
          BUILT FOR THE ROAD.
        </p>
      </footer> d
    </main>
  )
}

function StatCard({ label, value, description, icon }) {
  return (
    <article className="rounded-lg border border-neutral-800 bg-neutral-950 p-5 transition-colors hover:border-neutral-700">
      <div className="mb-5 flex items-center justify-between">
        <p className="text-sm text-neutral-400">{label}</p>
        <span className="text-sm text-amber-400">{icon}</span>
      </div>

      <p className="wrap-break-word text-2xl font-semibold tracking-tight text-white">
        {value}
      </p>

      <p className="mt-2 text-xs text-neutral-500">{description}</p>
    </article>
  )
}

export default Dashboard
