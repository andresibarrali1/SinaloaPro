import base from './playwright.voice-preset.config';
import {defineConfig} from '@playwright/test';
export default defineConfig({...base,testMatch:['sound-removal.spec.ts','voice-preset.spec.ts'],timeout:120000});
