import {defineConfig} from '@playwright/test';
import base from './playwright.voice-preset.config';
export default defineConfig({...base,testMatch:'color-roundtrip.spec.ts'});
