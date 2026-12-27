import assert from 'node:assert/strict';
import {test} from 'node:test';
import {strikeCondition} from './peril';

test('strike clauses read as plain sentences for every peril', () => {
  assert.equal(strikeCondition('snow', '2 in'), 'at least 2 in of snow falls');
  assert.equal(strikeCondition('rain', '10 mm'), 'at least 10 mm of rain falls');
  assert.equal(strikeCondition('wind', '60 km/h'), 'a wind gust of at least 60 km/h is recorded');
  assert.equal(strikeCondition('heat', '35 °C'), 'the temperature reaches at least 35 °C');
  assert.equal(strikeCondition('cold', '-10 °C'), 'the temperature drops to -10 °C or below');
});
