
import { useEffect, useState } from 'react'
import { supabase } from '../supabaseClient'
import TripMap from '../components/TripMap'

const initialForm = {
    mood: 'camping',
    start_location: '',
    budget: '5000',
    days: '2',
    max_distance_km: '300',
    car_model: '',
    fuel_type: 'diesel',
}

function TripPlanner({ session }) {
    const [form, setForm] = useState(initialForm)
    const [recommendations, setRecommendations] = useState([])
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const [vehicles, setVehicles] = useState([])
    const [vehiclesLoading, setVehiclesLoading] = useState(true)
    const [selectedVehicleId, setSelectedVehicleId] = useState('')
    const [mapData, setMapData] = useState(null)
    const [selectedTripIndex, setSelectedTripIndex] = useState(0)
    const [selectedStops, setSelectedStops] = useState({})
    const [mapLoading, setMapLoading] = useState(false)
    const [mapError, setMapError] = useState('')

    useEffect(() => {
        async function loadVehicles() {
            if (!session?.user?.id) {
                setVehicles([])
                setVehiclesLoading(false)
                return
            }

            setVehiclesLoading(true)

            const { data, error } = await supabase
                .from('vehicles')
                .select('id, name, model, year, fuel_type')
                .eq('user_id', session.user.id)

            if (error) {
                setError('Could not load your saved vehicles.')
                setVehicles([])
            } else {
                setVehicles(data || [])
            }

            setVehiclesLoading(false)
        }

        loadVehicles()
    }, [session?.user?.id])

    const handleVehicleChange = (e) => {
        const vehicleId = e.target.value
        setSelectedVehicleId(vehicleId)

        const vehicle = vehicles.find(
            (item) => String(item.id) === vehicleId
        )

        if (vehicle) {
            setForm((previous) => ({
                ...previous,
                car_model: [vehicle.name, vehicle.model]
                    .filter(Boolean)
                    .join(' '),
                fuel_type: (vehicle.fuel_type || 'other').toLowerCase(),
            }))
        }
    }

    const handleChange = (e) => {
        const { name, value } = e.target

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }))
    }

    const handleSubmit = async (e) => {
        e.preventDefault()

        setLoading(true)
        setError('')
        setRecommendations([])
        setMapData(null)
        setMapError('')

        try {
            const response = await fetch(
                'http://10.0.2.2:8000/recommend-trips',
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        ...form,
                        budget: Number(form.budget),
                        days: Number(form.days),
                        max_distance_km: Number(form.max_distance_km),
                    }),
                }
            )

            const data = await response.json()

            if (!response.ok) {
                throw new Error(
                    typeof data.detail === 'string'
                        ? data.detail
                        : 'Could not generate trip recommendations.'
                )
            }

            if (!Array.isArray(data.recommendations)) {
                throw new Error(
                    'The AI returned an unexpected response. Please try again.'
                )
            }

            setRecommendations(data.recommendations)
            setSelectedTripIndex(0)
            setMapLoading(true)

            try {
                const mapResponse = await fetch(
                    'http://10.0.2.2:8000/trip-map',
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            start_location: form.start_location,
                            destinations: data.recommendations.map((trip) => ({
                                destination: trip.destination,
                                region: trip.region,
                                map_destination: trip.map_destination || '',
                            })),
                        }),
                    }
                )

                const mapResult = await mapResponse.json()

                if (!mapResponse.ok) {
                    throw new Error(
                        typeof mapResult.detail === 'string'
                            ? mapResult.detail
                            : 'Could not load map data.'
                    )
                }

                setMapData(mapResult)
            } catch (mapErr) {
                setMapError(mapErr.message || 'Could not load the map.')
            } finally {
                setMapLoading(false)
            }
        } catch (err) {
            setError(
                err.message ||
                'Could not connect to the trip planner. Check that your backend is running.'
            )
        } finally {
            setLoading(false)
        }
    }

    const inputClass =
        'w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-neutral-100 outline-none transition-colors focus:border-amber-400 disabled:cursor-not-allowed disabled:opacity-50'

    const labelClass = 'mb-1.5 block text-sm text-neutral-400'

    const formatMoney = (amount) =>
        `₹${Number(amount || 0).toLocaleString('en-IN')}`

    const getNavigationUrl = (trip, provider = 'google') => {
        const destination = trip.map_destination || trip.destination
        const tripKey = destination
        const selectedStopKeys = selectedStops[tripKey] || []

        const selectedWaypoints = (trip.suggested_stops || [])
            .filter((stop, stopIndex) =>
                selectedStopKeys.includes(`${stop.name}-${stopIndex}`)
            )
            .map((stop) => `${stop.name}, ${stop.region}`)

        if (provider === 'apple') {
            const params = new URLSearchParams({
                saddr: form.start_location,
                daddr: destination,
                dirflg: 'd',
            })

            if (selectedWaypoints.length > 0) {
                params.set('waypoints', selectedWaypoints.join('|'))
            }

            return `https://maps.apple.com/?${params.toString()}`
        }

        const params = new URLSearchParams({
            api: '1',
            origin: form.start_location,
            destination,
            travelmode: 'driving',
        })

        if (selectedWaypoints.length > 0) {
            params.set('waypoints', selectedWaypoints.join('|'))
        }

        return `https://www.google.com/maps/dir/?${params.toString()}`
    }

    return (
        <main className="min-h-screen bg-neutral-950 px-5 py-8 text-white sm:px-8">
            <div className="mx-auto max-w-6xl">
                {/* Page Header */}
                <header className="mb-8 flex items-center justify-between gap-4 border-b border-neutral-800 pb-6">
                    <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
                            RigReady / Trip Planner
                        </p>

                        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                            Find your next adventure.
                        </h1>

                        <p className="mt-2 text-sm text-neutral-400">
                            Tell us your mood, budget and car. Let AI help you
                            plan your next drive.
                        </p>
                    </div>

                    <div className="hidden h-16 min-w-16 flex-col items-center justify-center rounded-md border border-neutral-800 bg-neutral-950 px-3 sm:flex">
                        <span className="text-xl font-semibold text-white">
                            {recommendations.length.toString().padStart(2, '0')}
                        </span>
                        <span className="text-xs text-neutral-500">
                            Trips
                        </span>
                    </div>
                </header>

                {/* Trip Planner Form */}
                <section className="mb-10">
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <h2 className="text-lg font-semibold text-white">
                            Plan your trip
                        </h2>

                        <span className="text-xs uppercase tracking-wider text-neutral-500">
                            Trip preferences
                        </span>
                    </div>

                    <form
                        onSubmit={handleSubmit}
                        className="rounded-lg border border-neutral-800 bg-neutral-950 p-4 sm:p-6"
                    >
                        <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                            {/* Mood */}
                            <div>
                                <label htmlFor="mood" className={labelClass}>
                                    What's your mood?
                                </label>

                                <select
                                    id="mood"
                                    name="mood"
                                    value={form.mood}
                                    onChange={handleChange}
                                    className={inputClass}
                                >
                                    <option value="offroad">
                                        Off-road adventure
                                    </option>
                                    <option value="long_drive">
                                        Long drive
                                    </option>
                                    <option value="camping">Camping</option>
                                    <option value="nature">Nature escape</option>
                                    <option value="road_trip">Road trip</option>
                                </select>
                            </div>

                            {/* Starting Location */}
                            <div>
                                <label
                                    htmlFor="start_location"
                                    className={labelClass}
                                >
                                    Starting location
                                </label>

                                <input
                                    id="start_location"
                                    name="start_location"
                                    value={form.start_location}
                                    onChange={handleChange}
                                    placeholder="e.g. Delhi"
                                    className={inputClass}
                                    minLength={2}
                                    maxLength={150}
                                    required
                                />
                            </div>

                            {/* Budget */}
                            <div>
                                <label htmlFor="budget" className={labelClass}>
                                    Total budget (₹)
                                </label>

                                <input
                                    id="budget"
                                    type="number"
                                    name="budget"
                                    value={form.budget}
                                    onChange={handleChange}
                                    min="1"
                                    max="1000000"
                                    className={inputClass}
                                    required
                                />
                            </div>

                            {/* Days */}
                            <div>
                                <label htmlFor="days" className={labelClass}>
                                    Number of days
                                </label>

                                <input
                                    id="days"
                                    type="number"
                                    name="days"
                                    value={form.days}
                                    onChange={handleChange}
                                    min="1"
                                    max="30"
                                    className={inputClass}
                                    required
                                />
                            </div>

                            {/* Maximum Distance */}
                            <div>
                                <label
                                    htmlFor="max_distance_km"
                                    className={labelClass}
                                >
                                    Maximum total distance (km)
                                </label>

                                <input
                                    id="max_distance_km"
                                    type="number"
                                    name="max_distance_km"
                                    value={form.max_distance_km}
                                    onChange={handleChange}
                                    min="1"
                                    max="10000"
                                    className={inputClass}
                                    required
                                />
                            </div>

                            {/* Vehicle */}
                            <div>
                                <label
                                    htmlFor="vehicle"
                                    className={labelClass}
                                >
                                    Choose your vehicle
                                </label>

                                <select
                                    id="vehicle"
                                    value={selectedVehicleId}
                                    onChange={handleVehicleChange}
                                    className={inputClass}
                                    required
                                    disabled={vehiclesLoading}
                                >
                                    <option value="">
                                        {vehiclesLoading
                                            ? 'Loading your vehicles...'
                                            : 'Select a saved vehicle'}
                                    </option>

                                    {vehicles.map((vehicle) => (
                                        <option
                                            key={vehicle.id}
                                            value={String(vehicle.id)}
                                        >
                                            {[
                                                vehicle.name,
                                                vehicle.model,
                                                vehicle.year,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </option>
                                    ))}
                                </select>

                                {!vehiclesLoading && vehicles.length === 0 && (
                                    <p className="mt-2 text-sm text-neutral-500">
                                        No saved vehicles found. Add a vehicle
                                        in RigReady first.
                                    </p>
                                )}

                                {selectedVehicleId && (
                                    <p className="mt-2 text-sm text-neutral-500">
                                        Fuel type: {form.fuel_type}
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Submit */}
                        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-neutral-800 pt-5">
                            <button
                                type="submit"
                                disabled={loading || vehiclesLoading || vehicles.length === 0}
                                className="rounded-md bg-amber-400 px-5 py-2.5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {loading
                                    ? 'Planning your adventure...'
                                    : 'Find My Perfect Trip →'}
                            </button>

                            {!vehiclesLoading && vehicles.length === 0 && (
                                <p className="text-sm text-neutral-500">
                                    Add a vehicle before planning your trip.
                                </p>
                            )}

                            {error && (
                                <p
                                    role="alert"
                                    aria-live="polite"
                                    className="text-sm text-red-400"
                                >
                                    {error}
                                </p>
                            )}
                        </div>
                    </form>
                </section>

                {/* Trip Results */}
                {recommendations.length > 0 && (
                    <section>
                        {/* Map */}
                        <div className="mb-10">
                            <div className="mb-4 flex items-center justify-between gap-3 border-b border-neutral-800 pb-3">
                                <h2 className="text-lg font-semibold text-white">
                                    Trip Map
                                </h2>

                                <span className="text-sm text-neutral-500">
                                    {recommendations.length}{' '}
                                    {recommendations.length === 1
                                        ? 'destination'
                                        : 'destinations'}
                                </span>
                            </div>

                            {mapLoading && (
                                <p className="mb-3 text-sm text-neutral-400">
                                    Finding destinations and calculating driving
                                    routes...
                                </p>
                            )}

                            {mapError && (
                                <p
                                    role="alert"
                                    className="mb-3 text-sm text-amber-400"
                                >
                                    Map unavailable: {mapError}
                                </p>
                            )}

                            {mapData && (
                                <>
                                    <TripMap
                                        startLocation={mapData.startLocation}
                                        destinations={mapData.destinations.map(
                                            (destination, index) => ({
                                                ...destination,
                                                onSelect: () =>
                                                    setSelectedTripIndex(index),
                                            })
                                        )}
                                        selectedDestination={
                                            mapData.destinations[
                                            selectedTripIndex
                                            ]
                                        }
                                        routes={mapData.routes.filter(
                                            (route) => {
                                                const selectedDestination =
                                                    mapData.destinations[
                                                    selectedTripIndex
                                                    ]

                                                return (
                                                    selectedDestination &&
                                                    route.destination ===
                                                    selectedDestination.name
                                                )
                                            }
                                        )}
                                    />

                                    <p className="mt-2 text-xs text-neutral-500">
                                        Select a trip below to view its driving
                                        route. Route availability depends on the
                                        mapping service.
                                    </p>
                                </>
                            )}
                        </div>

                        {/* Results Header */}
                        <div className="mb-6">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
                                RigReady / AI Results
                            </p>

                            <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                                Your next adventure starts here.
                            </h2>

                            <p className="mt-2 text-sm text-neutral-400">
                                {recommendations.length} trip ideas, tailored
                                to your preferences.
                            </p>
                        </div>

                        {/* Trip Cards */}
                        <div className="space-y-6">
                            {recommendations.map((trip, index) => {
                                const tripKey =
                                    trip.map_destination || trip.destination

                                const stops = trip.suggested_stops || []
                                const selectedStopKeys =
                                    selectedStops[tripKey] || []

                                return (
                                    <article
                                        key={`${trip.destination}-${index}`}
                                        onClick={() =>
                                            setSelectedTripIndex(index)
                                        }
                                        className={`cursor-pointer overflow-hidden rounded-lg border bg-neutral-950 transition-colors ${selectedTripIndex === index
                                                ? 'border-amber-400'
                                                : 'border-neutral-800 hover:border-neutral-700'
                                            }`}
                                    >
                                        {/* Trip Header */}
                                        <div className="border-b border-neutral-800 bg-neutral-950 p-5 sm:p-6">
                                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-400">
                                                TRIP{' '}
                                                {String(index + 1).padStart(
                                                    2,
                                                    '0'
                                                )}{' '}
                                                · {trip.region}
                                            </p>

                                            <h3 className="mt-3 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                                                {trip.destination}
                                            </h3>

                                            <p className="mt-2 text-sm leading-6 text-neutral-400">
                                                {trip.tagline}
                                            </p>

                                            {/* Trip Stats */}
                                            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                                <div className="rounded-md border border-neutral-800 bg-neutral-900 p-4">
                                                    <p className="text-xs text-neutral-500">
                                                        Distance
                                                    </p>
                                                    <p className="mt-1 text-lg font-semibold text-white">
                                                        {trip.estimated_distance_km}{' '}
                                                        km
                                                    </p>
                                                    <p className="mt-1 text-xs text-neutral-500">
                                                        Estimated round trip
                                                    </p>
                                                </div>

                                                <div className="rounded-md border border-neutral-800 bg-neutral-900 p-4">
                                                    <p className="text-xs text-neutral-500">
                                                        Driving time
                                                    </p>
                                                    <p className="mt-1 text-lg font-semibold text-white">
                                                        {trip.estimated_drive_hours}{' '}
                                                        hrs
                                                    </p>
                                                    <p className="mt-1 text-xs text-neutral-500">
                                                        Estimated total
                                                    </p>
                                                </div>

                                                <div className="col-span-2 rounded-md border border-amber-400/30 bg-amber-400/5 p-4 sm:col-span-1">
                                                    <p className="text-xs text-amber-400">
                                                        Estimated budget
                                                    </p>
                                                    <p className="mt-1 text-xl font-semibold text-white">
                                                        {formatMoney(
                                                            trip.estimated_total_cost_inr
                                                        )}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Trip Details */}
                                        <div className="space-y-7 p-5 sm:p-6">
                                            {/* Suggested Stops */}
                                            <section>
                                                <div className="mb-4 flex items-center justify-between gap-3 border-b border-neutral-800 pb-3">
                                                    <div>
                                                        <h4 className="text-base font-semibold text-white">
                                                            Suggested stops
                                                        </h4>
                                                        <p className="mt-1 text-sm text-neutral-400">
                                                            Choose extra places
                                                            to explore along
                                                            the way.
                                                        </p>
                                                    </div>

                                                    <span className="shrink-0 rounded-md border border-amber-400/30 bg-amber-400/5 px-3 py-1 text-xs font-medium text-amber-400">
                                                        {selectedStopKeys.length}{' '}
                                                        selected
                                                    </span>
                                                </div>

                                                <div className="space-y-3">
                                                    {stops.map(
                                                        (stop, stopIndex) => {
                                                            const stopKey = `${stop.name}-${stopIndex}`
                                                            const isSelected =
                                                                selectedStopKeys.includes(
                                                                    stopKey
                                                                )

                                                            return (
                                                                <label
                                                                    key={stopKey}
                                                                    onClick={(
                                                                        e
                                                                    ) =>
                                                                        e.stopPropagation()
                                                                    }
                                                                    className={`flex cursor-pointer gap-3 rounded-md border p-4 transition-colors ${isSelected
                                                                            ? 'border-amber-400 bg-amber-400/5'
                                                                            : 'border-neutral-800 bg-neutral-900 hover:border-neutral-700'
                                                                        }`}
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={
                                                                            isSelected
                                                                        }
                                                                        onChange={(
                                                                            e
                                                                        ) => {
                                                                            setSelectedStops(
                                                                                (
                                                                                    previous
                                                                                ) => {
                                                                                    const current =
                                                                                        previous[
                                                                                        tripKey
                                                                                        ] ||
                                                                                        []

                                                                                    return {
                                                                                        ...previous,
                                                                                        [tripKey]:
                                                                                            e
                                                                                                .target
                                                                                                .checked
                                                                                                ? [
                                                                                                    ...current,
                                                                                                    stopKey,
                                                                                                ]
                                                                                                : current.filter(
                                                                                                    (
                                                                                                        key
                                                                                                    ) =>
                                                                                                        key !==
                                                                                                        stopKey
                                                                                                ),
                                                                                    }
                                                                                }
                                                                            )
                                                                        }}
                                                                        className="mt-1 size-4 shrink-0 accent-amber-400"
                                                                    />

                                                                    <div className="min-w-0 flex-1">
                                                                        <p className="text-sm font-semibold text-white">
                                                                            {
                                                                                stop.name
                                                                            }
                                                                        </p>

                                                                        <p className="mt-1 text-xs text-neutral-500">
                                                                            {
                                                                                stop.region
                                                                            }
                                                                        </p>

                                                                        <p className="mt-2 text-sm leading-6 text-neutral-300">
                                                                            {
                                                                                stop.reason
                                                                            }
                                                                        </p>
                                                                    </div>

                                                                    {isSelected && (
                                                                        <span className="self-start text-amber-400">
                                                                            ✓
                                                                        </span>
                                                                    )}
                                                                </label>
                                                            )
                                                        }
                                                    )}

                                                    {stops.length === 0 && (
                                                        <p className="border border-dashed border-neutral-800 px-4 py-6 text-center text-sm text-neutral-500">
                                                            No extra stops
                                                            suggested for this
                                                            trip yet.
                                                        </p>
                                                    )}
                                                </div>
                                            </section>

                                            {/* Navigation */}
                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                <a
                                                    href={getNavigationUrl(
                                                        trip,
                                                        'google'
                                                    )}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    onClick={(e) =>
                                                        e.stopPropagation()
                                                    }
                                                    className="flex items-center justify-center gap-2 rounded-md bg-amber-400 px-5 py-2.5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-amber-300"
                                                >
                                                    Navigate with Google Maps
                                                </a>

                                                <a
                                                    href={getNavigationUrl(
                                                        trip,
                                                        'apple'
                                                    )}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    onClick={(e) =>
                                                        e.stopPropagation()
                                                    }
                                                    className="flex items-center justify-center gap-2 rounded-md border border-neutral-700 px-5 py-2.5 text-sm font-semibold text-neutral-200 transition-colors hover:border-amber-400 hover:text-amber-400"
                                                >
                                                    Navigate with Apple Maps
                                                </a>
                                            </div>

                                            {/* Why This Trip */}
                                            <section>
                                                <h4 className="text-base font-semibold text-white">
                                                    Why this trip?
                                                </h4>
                                                <p className="mt-2 text-sm leading-7 text-neutral-300">
                                                    {trip.why_it_fits}
                                                </p>
                                            </section>

                                            {/* Highlights */}
                                            <section>
                                                <h4 className="text-base font-semibold text-white">
                                                    Trip highlights
                                                </h4>

                                                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                                                    {(trip.highlights || []).map(
                                                        (highlight, i) => (
                                                            <li
                                                                key={i}
                                                                className="rounded-md border border-neutral-800 bg-neutral-900 p-3 text-sm leading-6 text-neutral-300"
                                                            >
                                                                <span className="mr-2 text-amber-400">
                                                                    ✦
                                                                </span>
                                                                {highlight}
                                                            </li>
                                                        )
                                                    )}
                                                </ul>
                                            </section>

                                            {/* Cost Breakdown */}
                                            <section>
                                                <h4 className="text-base font-semibold text-white">
                                                    Estimated cost breakdown
                                                </h4>

                                                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                                                    {Object.entries(
                                                        trip.cost_breakdown ||
                                                        {}
                                                    ).map(
                                                        ([
                                                            category,
                                                            amount,
                                                        ]) => (
                                                            <div
                                                                key={category}
                                                                className="rounded-md border border-neutral-800 bg-neutral-900 p-4"
                                                            >
                                                                <p className="text-sm capitalize text-neutral-400">
                                                                    {category.replaceAll(
                                                                        '_',
                                                                        ' '
                                                                    )}
                                                                </p>
                                                                <p className="mt-1 font-semibold text-white">
                                                                    {formatMoney(
                                                                        amount
                                                                    )}
                                                                </p>
                                                            </div>
                                                        )
                                                    )}
                                                </div>
                                            </section>

                                            {/* Itinerary */}
                                            <details className="group rounded-lg border border-neutral-800">
                                                <summary className="cursor-pointer list-none p-4 text-sm font-semibold text-white transition-colors hover:text-amber-400">
                                                    <span>
                                                        Explore the day-by-day
                                                        itinerary
                                                    </span>
                                                    <span className="float-right text-amber-400">
                                                        +
                                                    </span>
                                                </summary>

                                                <div className="space-y-5 border-t border-neutral-800 px-4 py-5">
                                                    {(trip.itinerary || []).map(
                                                        (day) => (
                                                            <div
                                                                key={day.day}
                                                                className="border-l-2 border-neutral-700 pl-4"
                                                            >
                                                                <p className="text-sm font-semibold text-amber-400">
                                                                    Day{' '}
                                                                    {day.day}:{' '}
                                                                    {day.title}
                                                                </p>

                                                                <ul className="mt-2 space-y-2 text-sm leading-6 text-neutral-300">
                                                                    {(
                                                                        day.activities ||
                                                                        []
                                                                    ).map(
                                                                        (
                                                                            activity,
                                                                            i
                                                                        ) => (
                                                                            <li
                                                                                key={
                                                                                    i
                                                                                }
                                                                            >
                                                                                •{' '}
                                                                                {
                                                                                    activity
                                                                                }
                                                                            </li>
                                                                        )
                                                                    )}
                                                                </ul>
                                                            </div>
                                                        )
                                                    )}
                                                </div>
                                            </details>

                                            {/* Travel Notes */}
                                            {trip.travel_notes?.length > 0 && (
                                                <section className="rounded-md border border-amber-400/30 bg-amber-400/5 p-4">
                                                    <h4 className="text-sm font-semibold text-amber-400">
                                                        Before you go
                                                    </h4>

                                                    <ul className="mt-3 space-y-2 text-sm leading-6 text-neutral-300">
                                                        {trip.travel_notes.map(
                                                            (note, i) => (
                                                                <li key={i}>
                                                                    • {note}
                                                                </li>
                                                            )
                                                        )}
                                                    </ul>
                                                </section>
                                            )}
                                        </div>
                                    </article>
                                )
                            })}
                        </div>

                        {/* Disclaimer */}
                        <p className="mt-6 border-t border-neutral-800 pt-4 text-xs leading-6 text-neutral-500">
                            AI-generated estimates only. Verify routes, actual
                            travel distances, current prices, weather, opening
                            times and access restrictions before travelling.
                            Costs may vary.
                        </p>
                    </section>
                )}
            </div>
        </main>
    )
}

export default TripPlanner
