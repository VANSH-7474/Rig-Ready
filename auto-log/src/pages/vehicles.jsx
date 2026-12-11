
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../supabaseClient'

function Vehicles({ session }) {
  const initialForm = {
    name: '',
    model: '',
    year: '',
    fuel_type: '',
    drivetrain: '',
    purchase_date: '',
    current_odometer_km: '',
  }

  const [form, setForm] = useState(initialForm)
  const [vehiclesList, setVehiclesList] = useState([])
  const [saving, setSaving] = useState(false)
  const [updatingVehicleId, setUpdatingVehicleId] = useState(null)
  const [odometerInputs, setOdometerInputs] = useState({})
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('success')
  const [fetching, setFetching] = useState(true)

  const fetchVehicles = useCallback(async () => {
    if (!session?.user?.id) {
      setVehiclesList([])
      setFetching(false)
      return
    }

    setFetching(true)

    const { data, error } = await supabase
      .from('vehicles')
      .select('*')
      .eq('user_id', session.user.id)
      .order('id', { ascending: false })

    if (error) {
      console.error('Error fetching vehicles:', error.message)
      setMessage('Unable to load vehicles.')
      setMessageType('error')
    } else {
      const vehicles = data ?? []
      setVehiclesList(vehicles)

      setOdometerInputs((previous) => {
        const next = { ...previous }

        vehicles.forEach((vehicle) => {
          if (!(vehicle.id in next)) {
            next[vehicle.id] =
              vehicle.current_odometer_km == null
                ? ''
                : String(vehicle.current_odometer_km)
          }
        })

        return next
      })
    }

    setFetching(false)
  }, [session?.user?.id])

  useEffect(() => {
    fetchVehicles()
  }, [fetchVehicles])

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

    const odometer = form.current_odometer_km.trim()
    const year = Number(form.year)

    if (
      !Number.isSafeInteger(year) ||
      year < 1886 ||
      year > new Date().getFullYear() + 1
    ) {
      setMessage('Enter a valid vehicle year.')
      setMessageType('error')
      return
    }

    if (
      odometer !== '' &&
      (!Number.isSafeInteger(Number(odometer)) ||
        Number(odometer) < 0)
    ) {
      setMessage('Enter a valid non-negative odometer reading.')
      setMessageType('error')
      return
    }

    setSaving(true)

    try {
      const vehicle = {
        name: form.name.trim(),
        model: form.model.trim(),
        year,
        fuel_type: form.fuel_type,
        drivetrain: form.drivetrain,
        purchase_date: form.purchase_date || null,
        current_odometer_km:
          odometer === '' ? null : Number(odometer),
        user_id: session.user.id,
      }

      const { error } = await supabase
        .from('vehicles')
        .insert([vehicle])

      if (error) throw error

      setForm({ ...initialForm })
      setMessage('Vehicle added successfully!')
      setMessageType('success')

      await fetchVehicles()
    } catch (error) {
      console.error('Unable to add vehicle:', error)

      setMessage(error.message || 'Unable to add vehicle.')
      setMessageType('error')
    } finally {
      setSaving(false)
    }
  }

  const handleOdometerChange = (vehicleId, value) => {
    setOdometerInputs((previous) => ({
      ...previous,
      [vehicleId]: value,
    }))
  }

  const handleOdometerUpdate = async (vehicle) => {
    setMessage('')

    if (!session?.user?.id) {
      setMessage('Please log in again.')
      setMessageType('error')
      return
    }

    const rawValue = String(
      odometerInputs[vehicle.id] ?? ''
    ).trim()

    if (
      rawValue === '' ||
      !Number.isSafeInteger(Number(rawValue)) ||
      Number(rawValue) < 0
    ) {
      setMessage(
        `Enter a valid current odometer reading for ${vehicle.name}.`
      )
      setMessageType('error')
      return
    }

    const newOdometer = Number(rawValue)
    const savedOdometer = vehicle.current_odometer_km

    if (
      savedOdometer != null &&
      newOdometer < Number(savedOdometer)
    ) {
      setMessage(
        `The new reading cannot be lower than the saved reading of ${Number(
          savedOdometer
        ).toLocaleString('en-IN')} km. Please verify the reading.`
      )
      setMessageType('error')
      return
    }

    setUpdatingVehicleId(vehicle.id)

    try {
      const { data, error } = await supabase
        .from('vehicles')
        .update({
          current_odometer_km: newOdometer,
        })
        .eq('id', vehicle.id)
        .eq('user_id', session.user.id)
        .select('id, current_odometer_km')
        .maybeSingle()

      if (error) throw error

      if (!data) {
        throw new Error(
          'Vehicle was not updated. Please refresh and try again.'
        )
      }

      setVehiclesList((previous) =>
        previous.map((item) =>
          item.id === vehicle.id
            ? {
              ...item,
              current_odometer_km:
                data.current_odometer_km,
            }
            : item
        )
      )

      setOdometerInputs((previous) => ({
        ...previous,
        [vehicle.id]: String(data.current_odometer_km),
      }))

      setMessage(
        `Current odometer updated for ${vehicle.name}!`
      )
      setMessageType('success')
    } catch (error) {
      console.error('Odometer update failed:', error)

      setMessage(
        error.message || 'Unable to update the odometer.'
      )
      setMessageType('error')
    } finally {
      setUpdatingVehicleId(null)
    }
  }

  const inputClass =
    'w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-neutral-100 outline-none transition-colors focus:border-amber-400'

  const labelClass = 'mb-1.5 block text-sm text-neutral-400'

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <header className="mb-8 flex items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
            RigReady / Garage
          </p>

          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            My Vehicles
          </h1>

          <p className="mt-2 text-sm text-neutral-400">
            Manage your vehicles and keep their odometer readings updated.
          </p>
        </div>

        <div className="flex h-16 min-w-16 flex-col items-center justify-center rounded-md border border-neutral-800 bg-neutral-950 px-3">
          <span className="text-xl font-semibold text-white">
            {vehiclesList.length.toString().padStart(2, '0')}
          </span>
          <span className="text-xs text-neutral-500">
            Vehicles
          </span>
        </div>
      </header>

      {message && (
        <div
          role="status"
          aria-live="polite"
          className={`mb-6 border p-3 text-sm ${messageType === 'error'
              ? 'border-red-500/30 bg-red-500/5 text-red-400'
              : 'border-amber-400/30 bg-amber-400/5 text-amber-400'
            }`}
        >
          {message}
        </div>
      )}

      <section className="mb-10">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">
            Add a vehicle
          </h2>

          <span className="text-xs uppercase tracking-wider text-neutral-500">
            Vehicle details
          </span>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-neutral-800 bg-neutral-950 p-4 sm:p-6"
        >
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="name" className={labelClass}>
                Name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                value={form.name}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label htmlFor="model" className={labelClass}>
                Model
              </label>
              <input
                id="model"
                name="model"
                type="text"
                value={form.model}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label htmlFor="year" className={labelClass}>
                Year
              </label>
              <input
                id="year"
                name="year"
                type="number"
                min="1886"
                max={new Date().getFullYear() + 1}
                value={form.year}
                onChange={handleChange}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label htmlFor="fuel_type" className={labelClass}>
                Fuel Type
              </label>
              <select
                id="fuel_type"
                name="fuel_type"
                value={form.fuel_type}
                onChange={handleChange}
                className={inputClass}
                required
              >
                <option value="">Select fuel type</option>
                <option value="Petrol">Petrol</option>
                <option value="Diesel">Diesel</option>
                <option value="CNG">CNG</option>
                <option value="Electric">Electric</option>
                <option value="Hybrid">Hybrid</option>
              </select>
            </div>

            <div>
              <label htmlFor="drivetrain" className={labelClass}>
                Drivetrain
              </label>
              <select
                id="drivetrain"
                name="drivetrain"
                value={form.drivetrain}
                onChange={handleChange}
                className={inputClass}
                required
              >
                <option value="">Select drivetrain</option>
                <option value="FWD">FWD</option>
                <option value="RWD">RWD</option>
                <option value="AWD">AWD</option>
                <option value="4WD">4WD</option>
              </select>
            </div>

            <div>
              <label htmlFor="purchase_date" className={labelClass}>
                Purchase Date{' '}
                <span className="text-neutral-600">(Optional)</span>
              </label>
              <input
                id="purchase_date"
                name="purchase_date"
                type="date"
                value={form.purchase_date}
                onChange={handleChange}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label
                htmlFor="current_odometer_km"
                className={labelClass}
              >
                Current Odometer (km){' '}
                <span className="text-neutral-600">(Optional)</span>
              </label>

              <input
                id="current_odometer_km"
                name="current_odometer_km"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                placeholder="e.g. 24500"
                value={form.current_odometer_km}
                onChange={handleChange}
                className={inputClass}
              />

              <p className="mt-1.5 text-xs text-neutral-500">
                Enter the reading shown on your vehicle's odometer.
                You can leave it blank and add it later.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-neutral-800 pt-5">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-amber-400 px-5 py-2.5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Adding vehicle...' : '+ Add vehicle'}
            </button>
          </div>
        </form>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between border-b border-neutral-800 pb-3">
          <h2 className="text-lg font-semibold text-white">
            Your Garage
          </h2>

          <span className="text-sm text-neutral-500">
            {vehiclesList.length}{' '}
            {vehiclesList.length === 1 ? 'vehicle' : 'vehicles'}
          </span>
        </div>

        {fetching ? (
          <p className="py-6 text-sm text-neutral-400">
            Loading vehicles...
          </p>
        ) : vehiclesList.length === 0 ? (
          <div className="border border-dashed border-neutral-800 px-4 py-8 text-center">
            <p className="text-sm text-neutral-300">
              No vehicles added yet.
            </p>
            <p className="mt-1 text-sm text-neutral-500">
              Your added vehicles will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-800 border-y border-neutral-800">
            {vehiclesList.map((vehicle) => {
              const odometerMissing =
                vehicle.current_odometer_km == null

              return (
                <article
                  key={vehicle.id}
                  className="py-5"
                >
                  <div className="flex items-start gap-4">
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
                        <path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11" />
                        <path d="M3 11h18v7H3z" />
                        <path d="M6 18v1.5M18 18v1.5M3 14h2M19 14h2" />
                      </svg>
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="wrap-break-word font-semibold text-white">
                        {vehicle.name} {vehicle.model}
                      </h3>

                      <p className="mt-1 text-sm text-neutral-400">
                        {vehicle.year}
                        <span className="text-neutral-600"> · </span>
                        {vehicle.fuel_type}
                        <span className="text-neutral-600"> · </span>
                        {vehicle.drivetrain}
                      </p>

                      {vehicle.purchase_date && (
                        <p className="mt-1 text-xs text-neutral-500">
                          Purchased {vehicle.purchase_date}
                        </p>
                      )}

                      <div className="mt-3">
                        <span
                          className={`inline-flex border px-2 py-1 text-xs ${odometerMissing
                              ? 'border-amber-400/30 bg-amber-400/5 text-amber-400'
                              : 'border-neutral-700 text-neutral-300'
                            }`}
                        >
                          {odometerMissing
                            ? 'Odometer not set'
                            : `Current: ${Number(
                              vehicle.current_odometer_km
                            ).toLocaleString('en-IN')} km`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-neutral-800 pt-4">
                    <label
                      htmlFor={`odometer-${vehicle.id}`}
                      className={labelClass}
                    >
                      {odometerMissing
                        ? 'Set current odometer (km)'
                        : 'Update current odometer (km)'}
                    </label>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id={`odometer-${vehicle.id}`}
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        placeholder="Enter current reading"
                        value={odometerInputs[vehicle.id] ?? ''}
                        onChange={(e) =>
                          handleOdometerChange(
                            vehicle.id,
                            e.target.value
                          )
                        }
                        className={inputClass}
                      />

                      <button
                        type="button"
                        onClick={() =>
                          handleOdometerUpdate(vehicle)
                        }
                        disabled={
                          updatingVehicleId !== null
                        }
                        className="shrink-0 rounded-md border border-amber-400/50 px-4 py-2.5 text-sm font-medium text-amber-400 transition-colors hover:bg-amber-400/10 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {updatingVehicleId === vehicle.id
                          ? 'Saving...'
                          : odometerMissing
                            ? 'Set reading'
                            : 'Update reading'}
                      </button>
                    </div>

                    <p className="mt-1.5 text-xs text-neutral-500">
                      Use the reading currently displayed on the
                      vehicle's odometer. A lower reading is rejected
                      to prevent accidentally rolling the value back.
                    </p>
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

export default Vehicles
