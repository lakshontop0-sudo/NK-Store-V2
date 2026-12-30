import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_MODES, gameModeLabel } from '../src/types/store.ts';
import { SERVER_INFO } from '../src/data/catalog.ts';
import { checkoutSchema, loginSchema, profileSchema, registrationSchema } from './phase2.ts';

const credential={email:'test@example.invalid',password:'test-password-only'};
const registration={...credential,displayName:'Fixture Player',region:'IN'};
const checkout={region:'IN',platform:'java',minecraftUsername:'FixturePlayer',items:[{productId:'rank',quantity:1}],paymentMethodId:'cd533ba1-ebe9-4a76-93ab-be198a5ee5c7',expectedTotal:99,requestId:'428bfd47-1b24-4adb-b3d7-6e8192bc3374'};

test('exactly three canonical game modes and confirmed Bedrock port',()=>{
  assert.deepEqual(GAME_MODES,['economy','survival','lifesteal']);
  assert.equal(SERVER_INFO.port,'19132');
  assert.deepEqual(SERVER_INFO.gameModes,GAME_MODES);
  assert.deepEqual(GAME_MODES.map(gameModeLabel),['Economy','Survival','Lifesteal']);
  assert.equal(gameModeLabel(undefined),'Not specified');
});
test('registration and login accept the three game modes and reject absent or unknown choices',()=>{
  for(const gameMode of GAME_MODES){
    assert.equal(registrationSchema.parse({...registration,gameMode}).gameMode,gameMode);
    assert.equal(loginSchema.parse({...credential,gameMode}).gameMode,gameMode);
  }
  for(const gameMode of [undefined,'','creative','Lifesteal',null,42]){
    assert.equal(registrationSchema.safeParse({...registration,gameMode}).success,false);
    assert.equal(loginSchema.safeParse({...credential,gameMode}).success,false);
  }
});
test('checkout requires an exact supported delivery game mode on every order',()=>{
  for(const gameMode of GAME_MODES){
    const order=checkoutSchema.parse({...checkout,gameMode});
    assert.equal(order.gameMode,gameMode);
    assert.equal(JSON.parse(JSON.stringify(order)).gameMode,gameMode);
  }
  for(const gameMode of [undefined,'','classic','creative',null,{}]){
    assert.equal(checkoutSchema.safeParse({...checkout,gameMode}).success,false);
  }
  assert.equal(checkoutSchema.safeParse({...checkout,gameMode:'survival',extraField:'economy'}).success,false);
});
test('existing profile changes need not invent a game mode and invalid preferences are rejected',()=>{
  assert.deepEqual(profileSchema.parse({displayName:'Legacy player'}),{displayName:'Legacy player'});
  for(const gameMode of GAME_MODES)assert.equal(profileSchema.parse({gameMode}).gameMode,gameMode);
  assert.equal(profileSchema.safeParse({gameMode:'classic'}).success,false);
});
