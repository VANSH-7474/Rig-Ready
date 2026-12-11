
import { useEffect } from 'react'
import {
    MapContainer,
    TileLayer,
    Marker,
    Popup,
    Polyline,
    useMap,
} from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// Fix default marker icons in Vite
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

delete L.Icon.Default.prototype._getIconUrl

L.Icon.Default.mergeOptions({
    iconRetinaUrl: markerIcon2x,
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
})

function FitMap({ points }) {
    const map = useMap()

    useEffect(() => {
        if (points.length === 1) {
            map.setView(points[0].position, 8)
        } else if (points.length > 1) {
            map.fitBounds(
                L.latLngBounds(points.map((point) => point.position)),
                { padding: [40, 40], maxZoom: 10 }
            )
        }
    }, [map, points])

    return null
}

function TripMap({
    startLocation,
    destinations = [],
    selectedDestination,
    routes = [],
}) {
    // Only show locations with real coordinates.
    const validDestinations = destinations.filter(
        (destination) =>
            Number.isFinite(destination.lat) &&
            Number.isFinite(destination.lng)
    )

    const start = startLocation &&
        Number.isFinite(startLocation.lat) &&
        Number.isFinite(startLocation.lng)
        ? {
            name: startLocation.name || 'Starting point',
            position: [startLocation.lat, startLocation.lng],
        }
        : null

    const points = [
        ...(start ? [start] : []),
        ...validDestinations.map((destination) => ({
            ...destination,
            position: [destination.lat, destination.lng],
        })),
    ]

    const center = points.length
        ? points[0].position
        : [28.6139, 77.209]

    const routeLines = routes.filter(
        (route) =>
            Array.isArray(route.coordinates) &&
            route.coordinates.length >= 2
    )

    return (
        <div className="overflow-hidden rounded-2xl border border-slate-800">
            <MapContainer
                center={center}
                zoom={6}
                scrollWheelZoom
                className="h-105 w-full"
            >
                <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                <FitMap points={points} />

                {start && (
                    <Marker position={start.position}>
                        <Popup>
                            <strong>Starting point</strong>
                            <br />
                            {start.name}
                        </Popup>
                    </Marker>
                )}

                {validDestinations.map((destination, index) => (
                    <Marker
                        key={`${destination.name}-${index}`}
                        position={[destination.lat, destination.lng]}
                        eventHandlers={{
                            click: () => {
                                if (destination.onSelect) {
                                    destination.onSelect()
                                }
                            },
                        }}
                    >
                        <Popup>
                            <strong>{destination.name}</strong>
                            {destination.region && (
                                <>
                                    <br />
                                    {destination.region}
                                </>
                            )}
                            {destination.distanceKm != null && (
                                <>
                                    <br />
                                    Estimated distance: {destination.distanceKm} km
                                </>
                            )}
                            {destination.driveHours != null && (
                                <>
                                    <br />
                                    Estimated drive: {destination.driveHours} hours
                                </>
                            )}
                        </Popup>
                    </Marker>
                ))}

                {routeLines.map((route, index) => (
                    <Polyline
                        key={index}
                        positions={route.coordinates}
                        pathOptions={{
                            color: '#f59e0b',
                            weight: 6,
                            opacity: 1,
                        }}
                    />
                ))}
            </MapContainer>

            <p className="bg-slate-900 px-4 py-3 text-xs text-slate-400">
                Map data © OpenStreetMap contributors. Destination markers and
                driving routes appear when verified coordinates and route data
                are provided.
            </p>
        </div>
    )
}

export default TripMap
