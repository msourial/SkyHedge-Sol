import { test } from "node:test";
import assert from "node:assert/strict";
import { CITY_INDEX } from "../../../shared/cities.ts";
import { formatTrigger, US_CITIES, usesImperial } from "./display-units.ts";

test("every US city in the shared index uses imperial, and other cities stay metric", () => {
  for (const city of CITY_INDEX) {
    assert.equal(usesImperial(city.name), city.countryCode === "US", city.name);
  }
  for (const name of ["New York", "Chicago", "Dallas", "Miami", "Seattle"]) assert.equal(usesImperial(name), true);
  for (const name of ["Toronto", "Montreal", "Dubai"]) assert.equal(usesImperial(name), false);
  assert.deepEqual([...US_CITIES].sort(), CITY_INDEX.filter((city) => city.countryCode === "US").map((city) => city.name).sort());
});

test("US rain and snow convert millimetres to inches at two decimals", () => {
  assert.equal(formatTrigger("New York", "rain", 10).label, "0.39 in");
  assert.equal(formatTrigger("Chicago", "snow", 10).amount, "0.39");
  assert.equal(formatTrigger("Chicago", "snow", 10).more, "in or more");
  assert.equal(formatTrigger("Miami", "rain", 5).label, "0.20 in");
  assert.equal(formatTrigger("Seattle", "rain", 25).label, "0.98 in");
  assert.equal(formatTrigger("Dallas", "rain", 1).label, "0.04 in");
  assert.equal(formatTrigger("New York", "rain", 10).below, "in");
});

test("Canada and other cities keep whole millimetres", () => {
  const toronto = formatTrigger("Toronto", "rain", 10);
  assert.equal(toronto.label, "10 mm");
  assert.equal(toronto.more, "mm or more");
  assert.equal(formatTrigger("Montreal", "snow", 2.5).label, "2.5 mm");
  assert.equal(formatTrigger("Dubai", "rain", 10).label, "10 mm");
});

test("US temperature is whole degrees Fahrenheit and wind is whole miles per hour", () => {
  assert.equal(formatTrigger("Miami", "heat", 20).label, "68°F");
  assert.equal(formatTrigger("Chicago", "cold", 0).label, "32°F");
  assert.equal(formatTrigger("Chicago", "cold", -5).label, "23°F");
  assert.equal(formatTrigger("Boston", "heat", 20).more, "°F or more");
  assert.equal(formatTrigger("Chicago", "wind", 10).label, "22 mph");
  assert.equal(formatTrigger("Toronto", "heat", 20).label, "20°C");
  assert.equal(formatTrigger("Toronto", "wind", 10).label, "10 m/s");
});
