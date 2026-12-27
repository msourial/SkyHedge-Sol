import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exactInchAmount,isExactInchRain,isUsNonRoundInchRain} from './round-inch';

test('only half-inch US rain steps count as round-inch strikes',()=>{
  assert.equal(exactInchAmount(12.7),'0.5');
  assert.equal(exactInchAmount(25.4),'1');
  assert.equal(exactInchAmount(50.8),'2');
  assert.equal(exactInchAmount(10),null);
  assert.equal(exactInchAmount(25),null);
  assert.equal(isExactInchRain(127),true);
  assert.equal(isExactInchRain(100),false);
  assert.equal(isUsNonRoundInchRain({city:'New York',thresholdTenths:100}),true);
  assert.equal(isUsNonRoundInchRain({city:'New York',thresholdTenths:250}),true);
  assert.equal(isUsNonRoundInchRain({city:'Chicago',thresholdTenths:50}),true);
  assert.equal(isUsNonRoundInchRain({city:'New York',thresholdTenths:127}),false);
  assert.equal(isUsNonRoundInchRain({city:'Toronto',thresholdTenths:100}),false);
});
