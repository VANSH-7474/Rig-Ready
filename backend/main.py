from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from dotenv import load_dotenv
import os
from fastapi import HTTPException
import json
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from websockets import route

load_dotenv()

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY")
)

app = FastAPI(title="AI Road Trip Planner")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():
    return {
        "message": "AI Road Trip Planner API is running!"
    }

@app.get("/health")
def health():
    return {
        "status": "ok"
    }



from httpcore2 import request
from pydantic import BaseModel, Field
from typing import Literal


class TripRequest(BaseModel):
    mood: Literal[
        "offroad",
        "long_drive",
        "camping",
        "nature",
        "road_trip"
    ]
    start_location: str = Field(min_length=2, max_length=150)
    budget: float = Field(gt=0, le=1000000)
    days: int = Field(ge=1, le=30)
    max_distance_km: int = Field(ge=1, le=10000)
    car_model: str = Field(min_length=1, max_length=100)
    fuel_type: Literal["petrol", "diesel", "cng", "electric", "hybrid", "other"]

    
class TripCostBreakdown(BaseModel):
    fuel: float
    food: float
    accommodation: float
    activities: float
    other: float


class TripDay(BaseModel):
    day: int
    title: str
    activities: list[str]


class SuggestedStop(BaseModel):
    name: str
    region: str
    reason: str


class TripIdea(BaseModel):
    destination: str
    map_destination: str
    suggested_stops: list[SuggestedStop] = Field(default_factory=list)
    region: str
    tagline: str
    why_it_fits: str
    estimated_distance_km: int
    estimated_drive_hours: float
    estimated_total_cost_inr: float
    cost_breakdown: TripCostBreakdown
    highlights: list[str]
    itinerary: list[TripDay]
    travel_notes: list[str]


class TripResponse(BaseModel):
    recommendations: list[TripIdea]



class MapDestinationInput(BaseModel):
    destination: str
    region: str = ""
    map_destination: str = ""


class TripMapRequest(BaseModel):
    start_location: str = Field(min_length=2, max_length=150)
    destinations: list[MapDestinationInput] = Field(max_length=3)


_geocode_cache = {}
_last_geocode_request = 0.0


def geocode_place(place: str):
    """Find a place's coordinates using Nominatim, with caching."""
    global _last_geocode_request

    query = place.strip()
    cache_key = query.casefold()

    if cache_key in _geocode_cache:
        return _geocode_cache[cache_key]

    # Respect Nominatim's public-server rate limit.
    wait = 1.1 - (time.monotonic() - _last_geocode_request)
    if wait > 0:
        time.sleep(wait)

    params = urlencode({
        "q": query,
        "format": "jsonv2",
        "limit": 1,
    })

    req = Request(
        f"https://nominatim.openstreetmap.org/search?{params}",
        headers={
            "User-Agent": "RigReadyAI/0.1 (road-trip planner prototype)"
        },
    )

    _last_geocode_request = time.monotonic()

    try:
        with urlopen(req, timeout=15) as response:
            results = json.loads(response.read().decode("utf-8"))

        if not results:
            _geocode_cache[cache_key] = None
            return None

        place_data = {
            "lat": float(results[0]["lat"]),
            "lng": float(results[0]["lon"]),
            "name": results[0].get("display_name", query),
        }

        _geocode_cache[cache_key] = place_data
        return place_data

    except Exception as exc:
        print(f"Geocoding failed for {query}: {exc}")
        return None


def get_driving_route(start, destination):
    """Get driving route details from OSRM."""
    coordinates = (
        f"{start['lng']},{start['lat']};"
        f"{destination['lng']},{destination['lat']}"
    )

    url = (
        f"https://router.project-osrm.org/route/v1/driving/"
        f"{coordinates}?overview=full&geometries=geojson"
    )

    req = Request(
        url,
        headers={"User-Agent": "RigReadyAI/0.1"},
    )

    try:
        with urlopen(req, timeout=20) as response:
            data = json.loads(response.read().decode("utf-8"))

        if data.get("code") != "Ok" or not data.get("routes"):
            print("OSRM returned no route:", data)
            return None

        route = data["routes"][0]

        # OSRM GeoJSON uses [longitude, latitude].
        # Leaflet expects [latitude, longitude].
        route_coordinates = [
            [lat, lng]
            for lng, lat in route["geometry"]["coordinates"]
        ]

        return {
            "coordinates": route_coordinates,
            "distanceKm": round(route["distance"] / 1000, 1),
            "driveHours": round(route["duration"] / 3600, 1),
        }

    except Exception as exc:
        print("OSRM ROUTING ERROR:", repr(exc))
        return None


@app.post("/trip-map")
def build_trip_map(request: TripMapRequest):
    start = geocode_place(request.start_location)
    print("DEBUG START:", start)
    print("DEBUG DESTINATIONS:", request.destinations)

    if not start:
        raise HTTPException(
            status_code=422,
            detail="Could not locate the starting location. Try a more specific place name.",
        )

    destinations = []
    routes = []

    for item in request.destinations:
        
        search_name = (
            f"{item.map_destination}, {item.region}"
            if item.region
            else item.map_destination
        )

        candidates = [search_name, item.map_destination]

        simple_name = (
            item.destination
            .split(" via ")[0]
            .split(" (")[0]
            .strip()
        )
        candidates.append(simple_name)

        if " & " in simple_name:
            for place in simple_name.split(" & "):
                candidates.append(f"{place.strip()}, {item.region}")
                candidates.append(place.strip())

        location = None
        tried = set()

        for candidate in candidates:
            candidate = candidate.strip()

            if candidate and candidate.casefold() not in tried:
                tried.add(candidate.casefold())
                location = geocode_place(candidate)
                print("DEBUG GEOCODE:", candidate, location)

                if location:
                    break


        if not location:
            destinations.append({
                "name": item.destination,
                "region": item.region,
                "lat": None,
                "lng": None,
                "distanceKm": None,
                "driveHours": None,
                "routeAvailable": False,
            })

            continue

        route = get_driving_route(start, location)
        print("DEBUG DESTINATION:", item.destination)
        print("DEBUG LOCATION:", location)
        print("DEBUG ROUTE:", route is not None)

        destinations.append({
            "name": item.destination,
            "region": item.region,
            "lat": location["lat"],
            "lng": location["lng"],
            "distanceKm": route["distanceKm"] if route else None,
            "driveHours": route["driveHours"] if route else None,
            "routeAvailable": route is not None,
        })

        if route:
            routes.append({
                "destination": item.destination,
                "coordinates": route["coordinates"],
                "distanceKm": route["distanceKm"],
                "driveHours": route["driveHours"],
            })

    return {
        "startLocation": {
            "name": request.start_location,
            "lat": start["lat"],
            "lng": start["lng"],
        },
        "destinations": destinations,
        "routes": routes,
    }



@app.post("/recommend-trips")
def recommend_trips(request: TripRequest):
    prompt = f"""
    You are RigReady, a personalised road-trip planner.

    Generate exactly 3 distinct trip ideas based on these preferences:

    Mood: {request.mood}
    Starting location: {request.start_location}
    Total budget in INR: {request.budget}
    Duration in days: {request.days}
    Maximum TOTAL round-trip distance in km:
    {request.max_distance_km}
    Car: {request.car_model}
    Fuel type: {request.fuel_type}

    Requirements:
    - Respect the user's budget, duration and distance limits.
    - Provide an itinerary covering the requested number of days.
    - Estimate fuel, food, accommodation, activities and other costs.
    - Make the expense breakdown reasonably consistent with the
      estimated total cost.
    - Use realistic suggestions, but do not pretend you have checked
      live maps, road conditions, prices or campsite availability.
    - Estimates must be clearly treated as estimates.
    - Never claim a destination or route has been verified.
    - If a constraint makes a suggestion impractical, explain this
      in travel_notes instead of making false promises.
    - Do not invent exact coordinates, booking links or live data.
    - For each trip, provide map_destination as one real, specific,
      map-searchable primary destination, such as "Mukteshwar, Uttarakhand".
    - Keep destination as the creative trip title.
    - map_destination must not contain multiple destinations, a route name,
      or a phrase such as "A to B loop".
    - For each trip, provide 2 to 4 suggested_stops when practical.
    - Every suggested stop must be a real, specific, searchable place
      suitable for a road-trip stop.
    - Each suggested stop must contain:
    - name: the actual place name, not an activity or description.
    - region: the state, city, or nearby area that helps locate it.
    - reason: a short explanation of why the stop is worthwhile.
    - Do not repeat the main destination as a suggested stop.
    - Prefer stops reasonably compatible with the main destination and trip.
    - Never invent coordinates, and do not claim that stops or routes
      have been live-verified.
    - If suitable stops cannot be suggested confidently, return an empty list.

    """

    try:
        response = client.interactions.create(
            model="gemini-3.8-flash",
            input=prompt,
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": TripResponse.model_json_schema(),
            },
        )

        result = TripResponse.model_validate_json(
            response.output_text
        )

        return {
            "message": "AI trip recommendations generated!",
            "recommendations": [
                trip.model_dump()
                for trip in result.recommendations
            ],
        }

    except Exception as e:
        print("Gemini API error:", str(e))
        raise HTTPException(
            status_code=502,
            detail="The AI service failed. Check the backend terminal."
        )

class MaintenanceServiceRecord(BaseModel):
    date: str
    odometer: int = Field(ge=0)
    description: str = Field(min_length=1, max_length=1000)
    cost: float = Field(ge=0)
    next_due_km: int | None = Field(default=None, ge=0)
    next_due_date: str | None = None


class MaintenanceRequest(BaseModel):
    vehicle_name: str = Field(min_length=1, max_length=100)
    car_model: str = Field(min_length=1, max_length=100)
    year: int | None = Field(default=None, ge=1900, le=2100)
    fuel_type: str = Field(min_length=1, max_length=30)
    current_odometer_km: int = Field(ge=0)
    service_history: list[MaintenanceServiceRecord] = Field(
        default_factory=list,
        max_length=100
    )


class MaintenanceRecommendation(BaseModel):
    title: str
    priority: Literal["high", "medium", "low"]
    reason: str
    recommended_action: str
    based_on: str


class MaintenanceResponse(BaseModel):
    overall_summary: str
    recommendations: list[MaintenanceRecommendation]
    general_note: str
    
@app.post("/maintenance-advice", response_model=MaintenanceResponse)
def maintenance_advice(request: MaintenanceRequest):
    service_history = [
        record.model_dump()
        for record in request.service_history
    ]

    prompt = f"""
    You are RigReady, an automotive maintenance advisor.

    Analyze the following vehicle details and recorded service history.

    Vehicle name: {request.vehicle_name}
    Model: {request.car_model}
    Year: {request.year or "Not provided"}
    Fuel type: {request.fuel_type}
    Current odometer reading: {request.current_odometer_km} km

    Recorded service history:
    {json.dumps(service_history, ensure_ascii=False)}

    Requirements:
    - Return concise, practical maintenance recommendations.
    - Prioritize items that have clear evidence in the supplied records.
    - Compare the current odometer with recorded next_due_km values.
    - Treat a service as kilometre-overdue only when the current
      odometer has reached or exceeded its recorded due reading.
    - Use recorded due dates as supplied; do not invent missing dates.
    - Do not assume the most recent service record is necessarily
      the latest service unless the supplied records support that.
    - Do not invent vehicle-specific service intervals, faults,
      inspections, or manufacturer requirements.
    - General recommendations must be clearly identified as general
      advice rather than confirmed problems with this vehicle.
    - If the service history is empty or insufficient, say so and
      suggest what information the owner should record next.
    - Never claim that you inspected or diagnosed the vehicle.
    - Do not present a recommendation as a confirmed mechanical fault
      without evidence in the supplied data.
    - Use priority "high" only for a clearly urgent maintenance concern
      supported by the supplied data. Otherwise use "medium" or "low".
    - Return a short overall summary and a concise general safety note.
    """

    try:
        response = client.interactions.create(
            model="gemini-3.8-flash",
            input=prompt,
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": MaintenanceResponse.model_json_schema(),
            },
        )

        result = MaintenanceResponse.model_validate_json(
            response.output_text
        )

        return result.model_dump()

    except Exception as e:
        print("Gemini maintenance API error:", str(e))
        raise HTTPException(
            status_code=502,
            detail="The maintenance AI service failed. "
                   "Check the backend terminal."
        )