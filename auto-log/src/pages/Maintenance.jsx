
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabaseClient'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

const formatDate = (value) => {
  if (!value) return 'Not set'

  const date = new Date(`${value}T00:00:00`)

  if (Number.isNaN(date.getTime())) return 'Not set'

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

const formatNumber = (value) =>
  Number(value).toLocaleString('en-IN')

const formatCurrency = (value) =>
  `₹${Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`

const getDueStatus = (vehicle, serviceLogs) => {
  const currentOdometer =
    vehicle.current_odometer_km == null
      ? null
      : Number(vehicle.current_odometer_km)

  // Logs are ordered newest first.
  const latestKmDue = serviceLogs.find(
    (log) => log.next_due_km != null
  )

  const latestDateDue = serviceLogs.find(
    (log) => log.next_due_date
  )

  const alerts = []

  if (currentOdometer == null) {
    alerts.push({
      type: 'warning',
      title: 'Odometer needs updating',
      detail:
        'Add a confirmed current odometer reading to calculate kilometre-based service reminders.',
    })
  } else if (latestKmDue) {
    const dueKm = Number(latestKmDue.next_due_km)
    const remainingKm = dueKm - currentOdometer

    if (remainingKm <= 0) {
      alerts.push({
        type: 'overdue',
        title: 'Service overdue by distance',
        detail: `The recorded service interval was ${formatNumber(
          Math.abs(remainingKm)
        )} km ago.`,
      })
    } else if (remainingKm <= 500) {
      alerts.push({
        type: 'upcoming',
        title: 'Service approaching',
        detail: `${formatNumber(
          remainingKm
        )} km remaining until the recorded service interval.`,
      })
    }
  }

  if (latestDateDue) {
    // Compare calendar dates without time-zone shifts.
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const dueDate = new Date(
      `${latestDateDue.next_due_date}T00:00:00`
    )

    if (!Number.isNaN(dueDate.getTime())) {
      const daysRemaining = Math.round(
        (dueDate.getTime() - today.getTime()) /
          (1000 * 60 * 60 * 24)
      )

      if (daysRemaining < 0) {
        alerts.push({
          type: 'overdue',
          title: 'Service date has passed',
          detail: `The recorded due date was ${formatDate(
            latestDateDue.next_due_date
          )}.`,
        })
      } else if (daysRemaining <= 30) {
        alerts.push({
          type: 'upcoming',
          title: 'Service date approaching',
          detail:
            daysRemaining === 0
              ? 'The recorded service due date is today.'
              : `The recorded service due date is in ${daysRemaining} day${
                  daysRemaining === 1 ? '' : 's'
                }.`,
        })
      }
    }
  }

  if (serviceLogs.length === 0) {
    alerts.push({
      type: 'warning',
      title: 'No service history',
      detail:
        'Add a service record with the next due distance or date to enable service reminders.',
    })
  } else if (!latestKmDue && !latestDateDue) {
    alerts.push({
      type: 'info',
      title: 'No service interval recorded',
      detail:
        'Add the next service due distance or date to calculate reminders.',
    })
  }

  if (alerts.length === 0) {
    alerts.push({
      type: 'good',
      title: 'No immediate service alert',
      detail:
        'No overdue or near-due interval was found in the recorded service data.',
    })
  }

  return alerts
}

const alertStyles = {
  overdue: {
    border: 'border-red-500/30',
    background: 'bg-red-500/5',
    text: 'text-red-400',
    label: 'OVERDUE',
  },
  upcoming: {
    border: 'border-amber-400/30',
    background: 'bg-amber-400/5',
    text: 'text-amber-400',
    label: 'UPCOMING',
  },
  warning: {
    border: 'border-neutral-700',
    background: 'bg-neutral-900',
    text: 'text-neutral-300',
    label: 'NEEDS ATTENTION',
  },
  info: {
    border: 'border-neutral-800',
    background: 'bg-neutral-950',
    text: 'text-neutral-400',
    label: 'INFO',
  },
  good: {
    border: 'border-emerald-500/25',
    background: 'bg-emerald-500/5',
    text: 'text-emerald-400',
    label: 'ON TRACK',
  },
}

function Maintenance({ session }) {
  const [vehicles, setVehicles] = useState([])
  const [serviceLogs, setServiceLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

  const [advice, setAdvice] = useState(null)
  const [adviceVehicleId, setAdviceVehicleId] = useState(null)
  const [adviceLoadingId, setAdviceLoadingId] = useState(null)
  const [adviceError, setAdviceError] = useState('')

  const fetchData = useCallback(async () => {
    if (!session?.user?.id) {
      setVehicles([])
      setServiceLogs([])
      setLoading(false)
      return
    }

    setLoading(true)
    setPageError('')

    try {
      const { data: vehicleData, error: vehicleError } =
        await supabase
          .from('vehicles')
          .select(
            'id, user_id, name, model, year, fuel_type, current_odometer_km'
          )
          .eq('user_id', session.user.id)
          .order('name')

      if (vehicleError) throw vehicleError

      const vehicleIds = (vehicleData ?? []).map(
        (vehicle) => vehicle.id
      )

      let logData = []

      if (vehicleIds.length > 0) {
        const { data, error } = await supabase
          .from('service_logs')
          .select(
            'id, vehicle_id, date, odometer, description, cost, next_due_km, next_due_date'
          )
          .in('vehicle_id', vehicleIds)
          .order('date', { ascending: false })

        if (error) throw error

        logData = data ?? []
      }

      setVehicles(vehicleData ?? [])
      setServiceLogs(logData)
    } catch (error) {
      console.error('Maintenance data error:', error)
      setPageError(
        error.message || 'Could not load maintenance data.'
      )
    } finally {
      setLoading(false)
    }
  }, [session?.user?.id])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const vehicleMaintenance = useMemo(
    () =>
      vehicles.map((vehicle) => {
        const logs = serviceLogs.filter(
          (log) => String(log.vehicle_id) === String(vehicle.id)
        )

        const alerts = getDueStatus(vehicle, logs)

        return {
          vehicle,
          logs,
          alerts,
          hasOverdue: alerts.some(
            (alert) => alert.type === 'overdue'
          ),
          hasUpcoming: alerts.some(
            (alert) => alert.type === 'upcoming'
          ),
        }
      }),
    [vehicles, serviceLogs]
  )

  const overdueCount = vehicleMaintenance.reduce(
    (total, item) =>
      total +
      item.alerts.filter((alert) => alert.type === 'overdue')
        .length,
    0
  )

  const upcomingCount = vehicleMaintenance.reduce(
    (total, item) =>
      total +
      item.alerts.filter((alert) => alert.type === 'upcoming')
        .length,
    0
  )

  const totalServiceSpend = serviceLogs.reduce(
    (total, log) => total + Number(log.cost || 0),
    0
  )

  const getGeminiAdvice = async (item) => {
    setAdvice(null)
    setAdviceError('')
    setAdviceVehicleId(item.vehicle.id)
    setAdviceLoadingId(item.vehicle.id)

    try {
      const vehicle = item.vehicle

      const payload = {
        vehicle_name: vehicle.name || 'My vehicle',
        car_model: vehicle.model || vehicle.name || 'Not specified',
        year: vehicle.year ?? null,
        fuel_type: vehicle.fuel_type || 'Not specified',
        current_odometer_km:
          vehicle.current_odometer_km == null
            ? null
            : Number(vehicle.current_odometer_km),
        service_history: item.logs.map((log) => ({
          date: log.date,
          odometer: Number(log.odometer),
          description: log.description || '',
          cost: Number(log.cost || 0),
          next_due_km:
            log.next_due_km == null
              ? null
              : Number(log.next_due_km),
          next_due_date: log.next_due_date || null,
        })),
      }

      const response = await fetch(
        `${API_URL}/maintenance-advice`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      )

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(
          data?.detail ||
            data?.message ||
            'The maintenance advisor could not generate advice.'
        )
      }

      if (
        !data ||
        typeof data.overall_summary !== 'string' ||
        !Array.isArray(data.recommendations)
      ) {
        throw new Error(
          'The advisor returned an unexpected response. Check the backend response schema.'
        )
      }

      setAdvice(data)
    } catch (error) {
      console.error('Gemini maintenance advice error:', error)
      setAdviceError(
        error.message ||
          'Could not connect to the maintenance advisor. Check that your backend is running.'
      )
    } finally {
      setAdviceLoadingId(null)
    }
  }

  const sectionTitle =
    'text-lg font-semibold tracking-tight text-white'

  const statCard =
    'border border-neutral-800 bg-neutral-950 p-4'

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <p className="text-sm text-neutral-400">
          Loading your maintenance dashboard...
        </p>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
            RigReady / Vehicle Care
          </p>

          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Maintenance
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-400">
            Monitor service intervals, catch overdue maintenance,
            and get Gemini-powered recommendations based on your
            recorded vehicle history.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchData}
          disabled={loading}
          className="rounded-md border border-neutral-700 px-4 py-2 text-sm text-neutral-200 transition-colors hover:border-amber-400 hover:text-amber-400 disabled:opacity-50"
        >
          Refresh data
        </button>
      </header>

      {pageError && (
        <div
          role="alert"
          className="mb-6 border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-400"
        >
          {pageError}
          <button
            type="button"
            onClick={fetchData}
            className="ml-3 underline underline-offset-4"
          >
            Try again
          </button>
        </div>
      )}

      <section className="mb-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={statCard}>
          <p className="text-sm text-neutral-400">Vehicles tracked</p>
          <p className="mt-3 text-2xl font-semibold text-white">
            {vehicles.length}
          </p>
        </div>

        <div className={statCard}>
          <p className="text-sm text-neutral-400">
            Overdue alerts
          </p>
          <p
            className={`mt-3 text-2xl font-semibold ${
              overdueCount > 0 ? 'text-red-400' : 'text-white'
            }`}
          >
            {overdueCount}
          </p>
        </div>

        <div className={statCard}>
          <p className="text-sm text-neutral-400">
            Upcoming alerts
          </p>
          <p
            className={`mt-3 text-2xl font-semibold ${
              upcomingCount > 0 ? 'text-amber-400' : 'text-white'
            }`}
          >
            {upcomingCount}
          </p>
        </div>

        <div className={statCard}>
          <p className="text-sm text-neutral-400">
            Recorded service spend
          </p>
          <p className="mt-3 wrap-break-word text-2xl font-semibold text-white">
            {formatCurrency(totalServiceSpend)}
          </p>
        </div>
      </section>

      {vehicles.length === 0 ? (
        <section className="border border-dashed border-neutral-800 px-5 py-12 text-center">
          <h2 className={sectionTitle}>No vehicles in your garage</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-neutral-400">
            Add a vehicle first. Once you record its odometer and
            service history, RigReady can start checking maintenance
            intervals.
          </p>
        </section>
      ) : (
        <>
          <section className="mb-10">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className={sectionTitle}>Vehicle status</h2>
                <p className="mt-1 text-sm text-neutral-500">
                  Based on saved service intervals and odometer data.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {vehicleMaintenance.map((item) => (
                <article
                  key={item.vehicle.id}
                  className="border border-neutral-800 bg-neutral-950 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-800 pb-4">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-neutral-500">
                        {item.vehicle.year || 'Year not set'}
                        {item.vehicle.fuel_type
                          ? ` · ${item.vehicle.fuel_type}`
                          : ''}
                      </p>

                      <h3 className="mt-1 text-lg font-semibold text-white">
                        {item.vehicle.name}{' '}
                        {item.vehicle.model || ''}
                      </h3>

                      <p className="mt-2 text-sm text-neutral-400">
                        Current odometer:{' '}
                        <span className="text-neutral-200">
                          {item.vehicle.current_odometer_km == null
                            ? 'Not recorded'
                            : `${formatNumber(
                                item.vehicle.current_odometer_km
                              )} km`}
                        </span>
                      </p>

                      <p className="mt-1 text-sm text-neutral-400">
                        Service records:{' '}
                        <span className="text-neutral-200">
                          {item.logs.length}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => getGeminiAdvice(item)}
                      disabled={adviceLoadingId !== null}
                      className="rounded-md bg-amber-400 px-4 py-2.5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {adviceLoadingId === item.vehicle.id
                        ? 'Analyzing...'
                        : 'Get Gemini advice'}
                    </button>
                  </div>

                  <div className="mt-4 space-y-3">
                    {item.alerts.map((alert, index) => {
                      const style = alertStyles[alert.type]

                      return (
                        <div
                          key={`${item.vehicle.id}-${alert.type}-${index}`}
                          className={`border ${style.border} ${style.background} p-3`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <p className="text-sm font-medium text-neutral-100">
                              {alert.title}
                            </p>

                            <span
                              className={`text-[10px] font-semibold tracking-wider ${style.text}`}
                            >
                              {style.label}
                            </span>
                          </div>

                          <p className="mt-1 text-sm leading-5 text-neutral-400">
                            {alert.detail}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {(advice || adviceError) && (
            <section className="mb-10 border border-neutral-800 bg-neutral-950 p-4 sm:p-6">
              <div className="mb-4 border-b border-neutral-800 pb-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
                  RigReady AI
                </p>

                <h2 className="mt-2 text-xl font-semibold text-white">
                  Gemini maintenance advisor
                </h2>

                <p className="mt-1 text-sm text-neutral-400">
                  {vehicles.find(
                    (vehicle) =>
                      String(vehicle.id) ===
                      String(adviceVehicleId)
                  )?.name || 'Selected vehicle'}
                </p>
              </div>

              {adviceError && (
                <div
                  role="alert"
                  className="border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-400"
                >
                  {adviceError}
                </div>
              )}

              {advice && (
                <>
                  <div className="mb-5">
                    <h3 className="text-sm font-semibold text-neutral-200">
                      Overall assessment
                    </h3>

                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-neutral-300">
                      {advice.overall_summary}
                    </p>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-neutral-200">
                      Recommendations
                    </h3>

                    {advice.recommendations.length === 0 ? (
                      <p className="text-sm text-neutral-400">
                        No specific recommendations were returned.
                      </p>
                    ) : (
                      advice.recommendations.map(
                        (recommendation, index) => {
                          const priority =
                            ['high', 'medium', 'low'].includes(
                              String(
                                recommendation.priority
                              ).toLowerCase()
                            )
                              ? String(
                                  recommendation.priority
                                ).toLowerCase()
                              : 'medium'

                          const priorityStyle = {
                            high: 'text-red-400 border-red-500/30',
                            medium:
                              'text-amber-400 border-amber-400/30',
                            low: 'text-neutral-400 border-neutral-700',
                          }[priority]

                          return (
                            <article
                              key={`${recommendation.title}-${index}`}
                              className="border border-neutral-800 p-4"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <h4 className="font-semibold text-white">
                                  {recommendation.title}
                                </h4>

                                <span
                                  className={`border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${priorityStyle}`}
                                >
                                  {priority} priority
                                </span>
                              </div>

                              <p className="mt-3 text-sm leading-6 text-neutral-300">
                                {recommendation.reason}
                              </p>

                              <div className="mt-3">
                                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                                  Recommended action
                                </p>

                                <p className="mt-1 text-sm leading-6 text-neutral-200">
                                  {recommendation.recommended_action}
                                </p>
                              </div>

                              {recommendation.based_on && (
                                <p className="mt-3 border-t border-neutral-800 pt-3 text-xs leading-5 text-neutral-500">
                                  Based on: {recommendation.based_on}
                                </p>
                              )}
                            </article>
                          )
                        }
                      )
                    )}
                  </div>

                  {advice.general_note && (
                    <p className="mt-5 border-t border-neutral-800 pt-4 text-xs leading-5 text-neutral-500">
                      {advice.general_note}
                    </p>
                  )}

                  <p className="mt-4 text-xs leading-5 text-neutral-500">
                    AI recommendations are advisory and rely on the
                    available records. Check your vehicle's owner
                    manual and consult a qualified mechanic when
                    needed.
                  </p>
                </>
              )}
            </section>
          )}

          <section className="border-t border-neutral-800 pt-6">
            <h2 className={sectionTitle}>How alerts work</h2>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="border border-neutral-800 p-4">
                <p className="text-sm font-medium text-red-400">
                  Overdue
                </p>
                <p className="mt-2 text-sm leading-5 text-neutral-400">
                  A recorded due distance has been reached or passed,
                  or a recorded due date is in the past.
                </p>
              </div>

              <div className="border border-neutral-800 p-4">
                <p className="text-sm font-medium text-amber-400">
                  Upcoming
                </p>
                <p className="mt-2 text-sm leading-5 text-neutral-400">
                  A recorded service interval is within 500 km or
                  its due date is within the next 30 days.
                </p>
              </div>

              <div className="border border-neutral-800 p-4">
                <p className="text-sm font-medium text-neutral-200">
                  Missing data
                </p>
                <p className="mt-2 text-sm leading-5 text-neutral-400">
                  RigReady flags missing readings or intervals
                  instead of guessing a vehicle's condition.
                </p>
              </div>
            </div>
          </section>
        </>
      )}
    </main>
  )
}

export default Maintenance
