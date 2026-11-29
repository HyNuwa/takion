import { getRandomValues } from 'expo-crypto';
import { randomSourceFromGetRandomValues } from '@takion/p16-core';

/** expo-crypto CSPRNG injected into core. */
export const random = randomSourceFromGetRandomValues(getRandomValues);
