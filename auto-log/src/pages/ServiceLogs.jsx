
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabaseClient'

const emptyForm = {
  vehicle_id: '',
  date: '',
  odometer: '',
  description: '',
  cost: '',
  next_due_km: '',
  next_due_date: '',
}

function ServiceLogs({ session }) {
  const [form, setForm] = useState(emptyForm)
  const [vehiclesList, setVehiclesList] = useState([])
  const [serviceLogs, setServiceLogs] = useState([])
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('success')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const fetchVehicles = useCallback(async () => {
    if (!session?.user?.id) {
      setVehiclesList([])
      return
    }

    const { data, error } = await supabase
      .from('vehicles')
      .select('id, name, model, current_odometer_km')
      .eq('user_id', session.user.id)
      .order('name')

    if (error) {
      console.error('Error fetching vehicles:', error)
      setMessage('Could not load vehicles.')
      setMessageType('error')
      return
    }

    setVehiclesList(data ?? [])
  }, [session?.user?.id])

  const fetchServiceLogs = useCallback(async () => {
    if (!session?.user?.id) {
      setServiceLogs([])
      return
    }

    // Fetch only records belonging to this user's vehicles.
    const { data: vehicles, error: vehiclesError } = await supabase
      .from('vehicles')
      .select('id')
      .eq('user_id', session.user.id)

    if (vehiclesError) {
      console.error('Error checking vehicle access:', vehiclesError)
      setMessage('Could not verify your vehicles.')
      setMessageType('error')
      return
    }

    const vehicleIds = (vehicles ?? []).map((vehicle) => vehicle.id)

    if (vehicleIds.length === 0) {
      setServiceLogs([])
      return
    }

    const { data, error } = await supabase
      .from('service_logs')
      .select('*, vehicles(name, model)')
      .in('vehicle_id', vehicleIds)
      .order('date', { ascending: false })

    if (error) {
      console.error('Error fetching service logs:', error)
      setMessage('Could not load service history.')
      setMessageType('error')
      return
    }

    setServiceLogs(data ?? [])
  }, [session?.user?.id])

  useEffect(() => {
    let cancelled = false

    const loadData = async () => {
      setLoading(true)

      await Promise.all([
        fetchVehicles(),
        fetchServiceLogs(),
      ])

      if (!cancelled) {
        setLoading(false)
      }
    }

    loadData()

    return () => {
      cancelled = true
    }
  }, [fetchVehicles, fetchServiceLogs])

  const handleChange = (e) => {
    const { name, value } = e.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setMessage('')
    setSaving(true)

    let serviceSaved = false
    let odometerSyncFailed = false

    try {
      if (!session?.user?.id) {
        throw new Error('Please log in again before saving a service.')
      }

      const selectedVehicle = vehiclesList.find(
        (vehicle) => String(vehicle.id) === String(form.vehicle_id)
      )

      if (!selectedVehicle) {
        throw new Error('Please select a valid vehicle.')
      }

      const odometer = Number(form.odometer)
      const cost = Number(form.cost)
      const nextDueKm = form.next_due_km
        ? Number(form.next_due_km)
        : null

      if (!Number.isSafeInteger(odometer) || odometer < 0) {
        throw new Error(
          'Enter a valid non-negative whole-number odometer reading.'
        )
      }

      if (
        selectedVehicle.current_odometer_km != null &&
        odometer < Number(selectedVehicle.current_odometer_km)
      ) {
        throw new Error(
          `This reading is lower than the vehicle's saved reading of ${Number(
            selectedVehicle.current_odometer_km
          ).toLocaleString('en-IN')} km. Please verify it first.`
        )
      }

      if (!Number.isFinite(cost) || cost < 0) {
        throw new Error('Enter a valid service cost.')
      }

      if (
        nextDueKm !== null &&
        (!Number.isSafeInteger(nextDueKm) || nextDueKm < 0)
      ) {
        throw new Error(
          'Enter a valid next-service odometer reading.'
        )
      }

      if (!form.date || !form.description.trim()) {
        throw new Error('Enter the service date and description.')
      }

      const record = {
        vehicle_id: form.vehicle_id,
        date: form.date,
        odometer,
        description: form.description.trim(),
        cost,
        next_due_km: nextDueKm,
        next_due_date: form.next_due_date || null,
      }

      const { error: insertError } = await supabase
        .from('service_logs')
        .insert(record)

      if (insertError) throw insertError

      serviceSaved = true

      // Update the stored reading only after the service is saved.
      const { error: odometerError } = await supabase
        .from('vehicles')
        .update({
          current_odometer_km: odometer,
        })
        .eq('id', record.vehicle_id)
        .eq('user_id', session.user.id)

      if (odometerError) {
        console.error('Odometer sync failed:', odometerError)
        odometerSyncFailed = true
      }

      setForm({ ...emptyForm })

      if (odometerSyncFailed) {
        setMessage(
          'Service saved, but the vehicle odometer could not be updated. Please check the vehicle record.'
        )
        setMessageType('error')
      } else {
        setMessage('Service record added successfully!')
        setMessageType('success')
      }
    } catch (error) {
      console.error('Error saving service record:', error)

      setMessage(
        serviceSaved
          ? 'Service was saved, but a follow-up update failed. Refresh and check your vehicle record.'
          : error.message || 'Could not save service record.'
      )
      setMessageType('error')
    } finally {
      await Promise.all([
        fetchVehicles(),
        fetchServiceLogs(),
      ])

      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-neutral-100 outline-none transition-colors focus:border-amber-400'

  const labelClass = 'mb-1.5 block text-sm text-neutral-400'

  const totalSpend = serviceLogs.reduce(
    (total, log) => total + (Number(log.cost) || 0),
    0
  )

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <header className="mb-8 flex items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
            RigReady / Maintenance
          </p>

          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Service Logs
          </h1>

          <p className="mt-2 text-sm text-neutral-400">
            Keep track of servicing, maintenance costs, and upcoming service intervals.
          </p>
        </div>

        <div className="flex h-16 min-w-16 flex-col items-center justify-center rounded-md border border-neutral-800 bg-neutral-950 px-3">
          <span className="text-xl font-semibold text-white">
            {serviceLogs.length.toString().padStart(2, '0')}
          </span>
          <span className="text-xs text-neutral-500">Records</span>
        </div>
      </header>

      <section className="mb-10">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">
            Add a service record
          </h2>

          <span className="text-xs uppercase tracking-wider text-neutral-500">
            Maintenance details
          </span>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-neutral-800 bg-neutral-950 p-4 sm:p-6"
        >
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="vehicle_id" className={labelClass}>
                Vehicle
              </label>

              <select
                id="vehicle_id"
                name="vehicle_id"
                value={form.vehicle_id}
                onChange={handleChange}
                className={inputClass}
                required
              >
                <option value="">Select a vehicle</option>

                {vehiclesList.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.name} {vehicle.model}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="date" className={labelClass}>
                Service Date
              </label>

              <input
                id="date"
                name="date"
                type="date"
                value={form.date}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label htmlFor="odometer" className={labelClass}>
                Odometer Reading (km)
              </label>

              <input
                id="odometer"
                name="odometer"
                type="number"
                min="0"
                step="1"
                value={form.odometer}
                onChange={handleChange}
                className={inputClass}
                required
              />

              {form.vehicle_id && (
                <p className="mt-1.5 text-xs text-neutral-500">
                  Saved reading:{' '}
                  {vehiclesList.find(
                    (vehicle) =>
                      String(vehicle.id) === String(form.vehicle_id)
                  )?.current_odometer_km == null
                    ? 'Not recorded'
                    : `${Number(
                      vehiclesList.find(
                        (vehicle) =>
                          String(vehicle.id) === String(form.vehicle_id)
                      ).current_odometer_km
                    ).toLocaleString('en-IN')} km`}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="cost" className={labelClass}>
                Service Cost (₹)
              </label>

              <input
                id="cost"
                name="cost"
                type="number"
                min="0"
                step="0.01"
                value={form.cost}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label htmlFor="next_due_km" className={labelClass}>
                Next Service Due (km)
                <span className="text-neutral-600"> · Optional</span>
              </label>

              <input
                id="next_due_km"
                name="next_due_km"
                type="number"
                min="0"
                step="1"
                value={form.next_due_km}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="next_due_date" className={labelClass}>
                Next Service Due Date
                <span className="text-neutral-600"> · Optional</span>
              </label>

              <input
                id="next_due_date"
                name="next_due_date"
                type="date"
                value={form.next_due_date}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="description" className={labelClass}>
                Service Description
              </label>

              <textarea
                id="description"
                name="description"
                value={form.description}
                onChange={handleChange}
                className={`${inputClass} min-h-24 resize-y`}
                rows={3}
                required
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-neutral-800 pt-5">
            <button
              type="submit"
              disabled={saving || vehiclesList.length === 0}
              className="rounded-md bg-amber-400 px-5 py-2.5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Saving record...' : '+ Add service record'}
            </button>

            {vehiclesList.length === 0 && !loading && (
              <p className="text-sm text-neutral-500">
                Add a vehicle before recording its service.
              </p>
            )}

            {message && (
              <p
                role="status"
                aria-live="polite"
                className={`text-sm ${messageType === 'error'
                    ? 'text-red-400'
                    : 'text-amber-400'
                  }`}
              >
                {message}
              </p>
            )}
          </div>
        </form>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-neutral-800 pb-3">
          <h2 className="text-lg font-semibold text-white">
            Service History
          </h2>

          <span className="text-sm text-neutral-500">
            {serviceLogs.length}{' '}
            {serviceLogs.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-4">
          <span className="text-sm text-neutral-400">
            Total recorded service spend
          </span>

          <span className="text-lg font-semibold text-white">
            ₹{totalSpend.toLocaleString('en-IN', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
        </div>

        {loading ? (
          <p className="py-6 text-sm text-neutral-400">
            Loading service history...
          </p>
        ) : serviceLogs.length === 0 ? (
          <div className="border border-dashed border-neutral-800 px-4 py-8 text-center">
            <p className="text-sm text-neutral-300">
              No service records yet.
            </p>

            <p className="mt-1 text-sm text-neutral-500">
              Your maintenance history will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-800 border-y border-neutral-800">
            {serviceLogs.map((log) => (
              <article key={log.id} className="flex gap-4 py-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-neutral-800 bg-neutral-950">
                  <svg
                    viewBox="0 0 24 24"
                    width="23"
                    height="23"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-amber-400"
                    aria-hidden="true"
                  >
                    <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17a2.1 2.1 0 0 0 3 3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-3-3z" />
                    <path d="m14 4 6 6" />
                  </svg>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="wrap-break-word font-semibold text-white">
                        {log.vehicles?.name || 'Unknown vehicle'}{' '}
                        {log.vehicles?.model || ''}
                      </h3>

                      <p className="mt-1 text-sm text-neutral-400">
                        {log.date
                          ? new Date(
                            `${log.date}T00:00:00`
                          ).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                          : 'Date not set'}
                        <span className="text-neutral-600"> · </span>
                        {Number(log.odometer).toLocaleString('en-IN')} km
                      </p>
                    </div>

                    <span className="shrink-0 text-base font-semibold text-amber-400">
                      ₹{Number(log.cost).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>

                  <p className="mt-3 whitespace-pre-wrap wrap-break-word text-sm leading-6 text-neutral-300">
                    {log.description}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-neutral-800 pt-3 text-sm sm:grid-cols-3">
                    <div>
                      <p className="mb-1 text-xs text-neutral-500">
                        Odometer
                      </p>
                      <p className="text-neutral-300">
                        {Number(log.odometer).toLocaleString('en-IN')} km
                      </p>
                    </div>

                    <div>
                      <p className="mb-1 text-xs text-neutral-500">
                        Next Service (km)
                      </p>
                      <p className="text-neutral-300">
                        {log.next_due_km != null
                          ? `${Number(log.next_due_km).toLocaleString('en-IN')} km`
                          : 'Not set'}
                      </p>
                    </div>

                    <div>
                      <p className="mb-1 text-xs text-neutral-500">
                        Next Service Date
                      </p>
                      <p className="text-neutral-300">
                        {log.next_due_date
                          ? new Date(
                            `${log.next_due_date}T00:00:00`
                          ).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                          : 'Not set'}
                      </p>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}

export default ServiceLogs
