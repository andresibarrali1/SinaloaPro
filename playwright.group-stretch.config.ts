import {defineConfig} from '@playwright/test';
import base from './playwright.voice-preset.config';
export default defineConfig({...base,testMatch:'group-stretch.spec.ts',timeout:120000});
