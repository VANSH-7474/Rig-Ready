import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabaseClient'

const emptyForm = {
  vehicle_id: '',
  date: '',
  odometer: '',
  litres: '',
  cost: '',
}

function FuelLogs({ session }) {
  const [form, setForm] = useState(emptyForm)
  const [vehiclesList, setVehiclesList] = useState([])
  const [fuelLogs, setFuelLogs] = useState([])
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
      .select('id, name, model')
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

  const fetchFuelLogs = useCallback(async () => {
    const { data, error } = await supabase
      .from('fuel_logs')
      .select('*, vehicles(name, model)')
      .order('date', { ascending: false })

    if (error) {
      console.error('Error fetching fuel logs:', error)
      setMessage('Could not load fuel history.')
      setMessageType('error')
      return
    }

    setFuelLogs(data ?? [])
  }, [])

  useEffect(() => {
    const loadData = async () => {
      setLoading(true)

      await Promise.all([
        fetchVehicles(),
        fetchFuelLogs(),
      ])

      setLoading(false)
    }

    loadData()
  }, [fetchVehicles, fetchFuelLogs])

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

    if (!session?.user?.id) {
      setMessage('Please log in first.')
      setMessageType('error')
      return
    }

    setSaving(true)

    try {
      const record = {
        vehicle_id: form.vehicle_id,
        date: form.date,
        odometer: Number(form.odometer),
        litres: Number(form.litres),
        cost: Number(form.cost),
      }

      const { error } = await supabase
        .from('fuel_logs')
        .insert(record)

      if (error) throw error

      setForm({ ...emptyForm })
      setMessage('Fuel record added successfully!')
      setMessageType('success')

      await fetchFuelLogs()
    } catch (error) {
      console.error('Error saving fuel record:', error)
      setMessage('Could not save fuel record.')
      setMessageType('error')
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-neutral-100 outline-none transition-colors focus:border-amber-400'

  const labelClass = 'mb-1.5 block text-sm text-neutral-400'

  const totalSpend = fuelLogs.reduce(
    (total, log) => total + (Number(log.cost) || 0),
    0
  )

  const totalLitres = fuelLogs.reduce(
    (total, log) => total + (Number(log.litres) || 0),
    0
  )

  const pricePerLitre =
    Number(form.litres) > 0 && Number(form.cost) >= 0
      ? Number(form.cost) / Number(form.litres)
      : null

  const formatCurrency = (value) =>
    Number(value || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })

  const formatDate = (date) =>
    date
      ? new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : 'Date not set'

  const formatLitres = (value) =>
    Number(value || 0).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
    })

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      {/* Header */}
      <header className="mb-8 flex items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
            RigReady / Fuel
          </p>

          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Fuel Logs
          </h1>

          <p className="mt-2 text-sm text-neutral-400">
            Track refuelling, fuel expenses, and consumption.
          </p>
        </div>

        <div className="flex h-16 min-w-16 flex-col items-center justify-center rounded-md border border-neutral-800 bg-neutral-950 px-3">
          <span className="text-xl font-semibold text-white">
            {fuelLogs.length.toString().padStart(2, '0')}
          </span>
          <span className="text-xs text-neutral-500">Records</span>
        </div>
      </header>

      {/* Fuel Form */}
      <section className="mb-10">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">
            Add a fuel record
          </h2>

          <span className="text-xs uppercase tracking-wider text-neutral-500">
            Refuelling details
          </span>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-neutral-800 bg-neutral-950 p-4 sm:p-6"
        >
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Vehicle */}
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

            {/* Date */}
            <div>
              <label htmlFor="date" className={labelClass}>
                Refuelling Date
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

            {/* Odometer */}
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
            </div>

            {/* Fuel Quantity */}
            <div>
              <label htmlFor="litres" className={labelClass}>
                Fuel Quantity (L)
              </label>

              <input
                id="litres"
                name="litres"
                type="number"
                min="0.01"
                step="0.01"
                value={form.litres}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            {/* Cost */}
            <div>
              <label htmlFor="cost" className={labelClass}>
                Fuel Cost (₹)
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

            {/* Price per Litre */}
            <div>
              <span className={labelClass}>
                Price per Litre
                <span className="text-neutral-600"> · Auto</span>
              </span>

              <div className={`${inputClass} flex min-h-10.5 items-center`}>
                {pricePerLitre !== null ? (
                  <span className="text-neutral-100">
                    ₹{formatCurrency(pricePerLitre)}/L
                  </span>
                ) : (
                  <span className="text-neutral-500">
                    Auto-calculated
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-neutral-800 pt-5">
            <button
              type="submit"
              disabled={saving || vehiclesList.length === 0}
              className="rounded-md bg-amber-400 px-5 py-2.5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Saving record...' : '+ Add fuel record'}
            </button>

            {vehiclesList.length === 0 && !loading && (
              <p className="text-sm text-neutral-500">
                Add a vehicle before recording fuel.
              </p>
            )}

            {message && (
              <p
                role="status"
                aria-live="polite"
                className={`text-sm ${
                  messageType === 'error'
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

      {/* Fuel History */}
      <section>
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-neutral-800 pb-3">
          <h2 className="text-lg font-semibold text-white">
            Fuel History
          </h2>

          <span className="text-sm text-neutral-500">
            {fuelLogs.length} {fuelLogs.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {/* Spending Summary */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-4">
          <div>
            <span className="text-sm text-neutral-400">
              Total recorded fuel spend
            </span>

            <p className="mt-1 text-xs text-neutral-500">
              {formatLitres(totalLitres)} litres recorded
            </p>
          </div>

          <span className="text-lg font-semibold text-white">
            ₹{formatCurrency(totalSpend)}
          </span>
        </div>

        {loading ? (
          <p className="py-6 text-sm text-neutral-400">
            Loading fuel history...
          </p>
        ) : fuelLogs.length === 0 ? (
          <div className="border border-dashed border-neutral-800 px-4 py-8 text-center">
            <p className="text-sm text-neutral-300">
              No fuel records yet.
            </p>

            <p className="mt-1 text-sm text-neutral-500">
              Your refuelling history will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-800 border-y border-neutral-800">
            {fuelLogs.map((log) => {
              const litres = Number(log.litres) || 0
              const cost = Number(log.cost) || 0
              const rate = litres > 0 ? cost / litres : null

              return (
                <article key={log.id} className="flex gap-4 py-5">
                  {/* Fuel Icon */}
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
                      <path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />
                      <path d="M3 21h14M7 7h6v5H7zM16 8h2l2 3v6a2 2 0 0 0 4 0v-5" />
                    </svg>
                  </div>

                  {/* Record Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="wrap-break-word font-semibold text-white">
                          {log.vehicles?.name || 'Unknown vehicle'}{' '}
                          {log.vehicles?.model || ''}
                        </h3>

                        <p className="mt-1 text-sm text-neutral-400">
                          {formatDate(log.date)}
                          <span className="text-neutral-600"> · </span>
                          {Number(log.odometer).toLocaleString('en-IN')} km
                        </p>
                      </div>

                      <span className="shrink-0 text-base font-semibold text-amber-400">
                        ₹{formatCurrency(cost)}
                      </span>
                    </div>

                    <p className="mt-3 whitespace-pre-wrap wrap-break-word text-sm leading-6 text-neutral-300">
                      {formatLitres(litres)} litres refuelled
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
                          Fuel Quantity
                        </p>
                        <p className="text-neutral-300">
                          {formatLitres(litres)} L
                        </p>
                      </div>

                      <div>
                        <p className="mb-1 text-xs text-neutral-500">
                          Price per Litre
                        </p>
                        <p className="text-neutral-300">
                          {rate !== null
                            ? `₹${formatCurrency(rate)}`
                            : 'Not set'}
                        </p>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}

export default FuelLogs
