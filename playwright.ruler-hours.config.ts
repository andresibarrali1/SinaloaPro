import {defineConfig} from '@playwright/test';
import base from './playwright.voice-preset.config';
export default defineConfig({...base,testMatch:'ruler-hours.spec.ts'});
