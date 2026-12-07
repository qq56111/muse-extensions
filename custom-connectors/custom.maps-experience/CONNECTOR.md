# Maps Experience

- `custom.maps-experience` connects Muse to Google Maps Platform Maps Experience agent tools through its hosted MCP server at `https://mapstools.googleapis.com/mcp`. It authenticates with the registered `api_key` credential in the `X-Goog-Api-Key` header and calls only `mapstools.googleapis.com`.

- The helper is `~/workspace/custom-connectors/custom.maps-experience/bin/client.py`. It offers `list-tools` and `call-tool` over Streamable HTTP and sends the credential as a surrogate that Muse swaps for the real key on egress.

- The API is enabled on the user's Google Cloud project `tts-server-cd-meta`, which has billing enabled. The API key is restricted to Maps Experience agent tools.

## Connect

- The connection was registered with `credentials.request_api_access` and these details. Reuse them to reconnect:

```json
{
  "provider": "maps-experience",
  "auth_scheme": "api_key",
  "placement": "custom_header:X-Goog-Api-Key",
  "api_hosts": ["mapstools.googleapis.com"]
}
```

- Before the first change in a conversation, prove access with a harmless read:

```text
python3 ~/workspace/custom-connectors/custom.maps-experience/bin/client.py list-tools
```

## Credentials

- The registered connection holds the credential. Helpers import `/opt/muse/skills/custom-connector-setup/bin/dynamic_credentials.py`, which returns an `hsurr:` surrogate and places it where the provider reads the key. Muse swaps in the real credential only on an approved request to a registered host.

- Never put a key, token, password or cookie in this doc, a helper, a command argument, an environment variable or a log. Never ask the user to paste one in chat.

- Keep redirects disabled on authenticated requests.

- On a 401 or 403, check the request first. Confirm that the helper attached the credential, that the host is registered and that the placement and scopes match.

- Only when a request that carried the credential is still rejected, call `credentials.request_api_access` with the details above and `"reconnect": true`.

## Search places

- Search for places, businesses and addresses and get an AI generated summary plus place IDs, coordinates and Google Maps links for each result. This operation reads data only and is verified.

```text
python3 ~/workspace/custom-connectors/custom.maps-experience/bin/client.py call-tool --name search_places --arguments-file <path-to-json>
```

- Write the arguments as one JSON object in a file. `textQuery` is required and must carry enough location context, such as a city name. Optional fields are `languageCode` (use `ja` for Japanese answers), `regionCode` (use `JP` for the user), `locationBias`, `pageSize` and `includeExtendedDetails`.

- Keep `pageSize` at 5 or below and `includeExtendedDetails` false unless the user asks for review insights, atmosphere or a comparison of more than five places, because larger values bill under the Pro SKU.

- Read the place `id` (a place ID such as `places/ChIJ...` or the bare `ChIJ...` form) from the result and reuse it in `lookup_weather`. Attribute grounded output to Google Maps when you present it.

## Lookup weather

- Get current weather, forecasts and air quality for one location. This operation reads data only and is verified.

```text
python3 ~/workspace/custom-connectors/custom.maps-experience/bin/client.py call-tool --name lookup_weather --arguments-file <path-to-json>
```

- Set `location` to exactly one of `placeId`, `address` or `latLng` with `latitude` and `longitude`. A bare latitude and longitude pair at the top level of `location` is rejected with HTTP 400.

- Set `capabilities` to a non-empty list such as `["WEATHER"]`. Omitting it returns an error that at least one capabilities value must be specified. Add `AIR_QUALITY` for air quality. `POLLEN` bills under the Pro SKU.

## Compute routes

- Compute a route between an origin and a destination and read its distance and duration. This operation reads data only and is untested.

```text
python3 ~/workspace/custom-connectors/custom.maps-experience/bin/client.py call-tool --name compute_routes --arguments-file <path-to-json>
```

- `origin` and `destination` are required. Keep `routingPreference` off the traffic aware optimal value unless the user asks for a travel time in current traffic, because that value bills under the Pro SKU. The response carries a `retrievalToken` that `search_along_route` accepts.

## Search along route

- Find places along a route from `compute_routes`. This operation reads data only and is untested. Every request bills under the Pro SKU, so call it only when the user asks for places along a route.

```text
python3 ~/workspace/custom-connectors/custom.maps-experience/bin/client.py call-tool --name search_along_route --arguments-file <path-to-json>
```

- `textQuery` is required. Pass one of `retrievalToken`, `routeEndpoints` or `encodedPolyline` from a routes result.

## Resolve names and Maps URLs

- Resolve free-form location names or Google Maps URLs to place IDs. These operations read data only and are untested. Resolution requests bill under a Places API IDs Only SKU at no charge.

```text
python3 ~/workspace/custom-connectors/custom.maps-experience/bin/client.py call-tool --name resolve_names --arguments-file <path-to-json>
python3 ~/workspace/custom-connectors/custom.maps-experience/bin/client.py call-tool --name resolve_maps_urls --arguments-file <path-to-json>
```

- `resolve_names` takes a `queries` list. `resolve_maps_urls` takes a `urls` list.

## Recover from errors

- An HTTP 400 from `lookup_weather` means the arguments shape is wrong. Check that `location` uses one of `placeId`, `address` or `latLng` and that `capabilities` is present and non-empty before retrying.

- A tool result with `isError` carries the provider message in its text. Read it and fix the arguments instead of replaying the same call.

- The client retries nothing and follows no redirects. After a failed or timed-out call, check the current state with a read before trying again.

## Limits

- Billing runs per request under two SKUs of one product. Essentials allows 10,000 requests a month at no charge and then costs $7.00 per 1,000 requests. Pro allows 5,000 requests a month at no charge and then costs $14.00 per 1,000 requests.

- A request bills under Pro when it calls `search_along_route`, sets `pageSize` above 5, sets `includeExtendedDetails` true, uses traffic aware optimal routing, passes more than 10 intermediate waypoints, asks for `POLLEN`, or asks for air quality at a past date or hour.

- The connector returns data and summaries only. It does not render map images, and the existing Places Search connector remains the route for place photos and full review text.

## Related skills

- Use `muse.skill_search` to find other skills and `muse.connector_search` to find other connectors.
