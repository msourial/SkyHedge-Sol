import { test } from "node:test";
import assert from "node:assert/strict";
import { CITY_INDEX } from "../../../shared/cities.ts";
import { exactInchAmount, formatTrigger, isExactInchRain, isUsNonRoundInchRain, replyInCityUnits, US_CITIES, usesImperial } from "./display-units.ts";

test("every US city in the shared index uses imperial, and other cities stay metric", () => {
  for (const city of CITY_INDEX) {
    assert.equal(usesImperial(city.name), city.countryCode === "US", city.name);
  }
  for (const name of ["New York", "Chicago", "Dallas", "Miami", "Seattle"]) assert.equal(usesImperial(name), true);
  for (const name of ["Toronto", "Montreal", "Dubai"]) assert.equal(usesImperial(name), false);
  assert.deepEqual([...US_CITIES].sort(), CITY_INDEX.filter((city) => city.countryCode === "US").map((city) => city.name).sort());
});

test("US rain converts millimetres to inches and snow converts centimetres", () => {
  assert.equal(formatTrigger("New York", "rain", 10).label, "0.39 in");
  assert.equal(formatTrigger("New York", "snow", 5.1).label, "2 in");
  assert.equal(formatTrigger("New York", "wind", 64.4).label, "40 mph");
  assert.equal(formatTrigger("New York", "heat", 15.6).label, "60°F");
  assert.equal(formatTrigger("New York", "cold", -3.9).label, "25°F");
  assert.equal(formatTrigger("Chicago", "snow", 5).more, "in or more");
  assert.equal(formatTrigger("Miami", "rain", 5).label, "0.20 in");
  assert.equal(formatTrigger("Seattle", "rain", 25).label, "0.98 in");
  assert.equal(formatTrigger("Dallas", "rain", 1).label, "0.04 in");
  assert.equal(formatTrigger("New York", "rain", 10).below, "in");
});

test("exact inch thresholds print without trailing zeros", () => {
  assert.equal(formatTrigger("New York", "rain", 12.7).label, "0.5 in");
  assert.equal(formatTrigger("New York", "rain", 12.7).amount, "0.5");
  assert.equal(formatTrigger("New York", "rain", 25.4).label, "1 in");
  assert.equal(formatTrigger("New York", "rain", 50.8).label, "2 in");
  assert.equal(formatTrigger("Toronto", "rain", 12.7).label, "12.7 mm");
});

test("Canada and other cities keep whole millimetres and centimetres", () => {
  const toronto = formatTrigger("Toronto", "rain", 10);
  assert.equal(toronto.label, "10 mm");
  assert.equal(toronto.more, "mm or more");
  assert.equal(formatTrigger("Montreal", "snow", 2.5).label, "2.5 cm");
  assert.equal(formatTrigger("Dubai", "rain", 10).label, "10 mm");
});

test("a Gemini reply uses inches for US cities and millimetres for Canada", () => {
  const reply = "Chicago (5 mm and 10 mm). Toronto and Montreal feature 5 mm, 10 mm, and 25 mm. New York and Chicago have 10 mm rain markets for Dec 8-9, plus New York has a 25 mm market and Chicago has a 5 mm market.";
  const shown = replyInCityUnits(reply);
  assert.match(shown, /Chicago \(0\.20 in and 0\.39 in\)/);
  assert.match(shown, /Toronto and Montreal feature 5 mm, 10 mm, and 25 mm/);
  assert.match(shown, /have 0\.39 in rain markets for Dec 8-9/);
  assert.match(shown, /New York has a 0\.98 in market/);
  assert.match(shown, /Chicago has a 0\.20 in market/);
  assert.doesNotMatch(shown, /Chicago \(5 mm/);
});

test("temperature is max or min and wind is km/h or mph", () => {
  assert.equal(formatTrigger("Miami", "heat", 20).label, "68°F");
  assert.equal(formatTrigger("Boston", "heat", 20).more, "°F or above");
  assert.equal(formatTrigger("Chicago", "cold", 0).label, "32°F");
  assert.equal(formatTrigger("Chicago", "cold", -5).label, "23°F");
  assert.equal(formatTrigger("Chicago", "cold", -5).more, "°F or below");
  assert.equal(formatTrigger("Chicago", "wind", 80).label, "50 mph");
  assert.equal(formatTrigger("Toronto", "heat", 30).label, "30°C");
  assert.equal(formatTrigger("Toronto", "heat", 30).more, "°C or above");
  assert.equal(formatTrigger("Toronto", "cold", 0).more, "°C or below");
  assert.equal(formatTrigger("Toronto", "wind", 60).label, "60 km/h");
});

test("only half-inch US rain steps count as round-inch strikes", () => {
  assert.equal(exactInchAmount(12.7), "0.5");
  assert.equal(exactInchAmount(25.4), "1");
  assert.equal(exactInchAmount(50.8), "2");
  assert.equal(exactInchAmount(10), null);
  assert.equal(exactInchAmount(25), null);
  assert.equal(exactInchAmount(5), null);
  assert.equal(isExactInchRain(127), true);
  assert.equal(isExactInchRain(100), false);
  assert.equal(isUsNonRoundInchRain({city: "New York", thresholdTenths: 100}), true);
  assert.equal(isUsNonRoundInchRain({city: "New York", thresholdTenths: 250}), true);
  assert.equal(isUsNonRoundInchRain({city: "Chicago", thresholdTenths: 50}), true);
  assert.equal(isUsNonRoundInchRain({city: "New York", thresholdTenths: 127}), false);
  assert.equal(isUsNonRoundInchRain({city: "Toronto", thresholdTenths: 100}), false);
});
