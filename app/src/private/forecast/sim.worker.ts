// Web Worker прогноза (только владельцу: собирается в dist/private/, см. worker в vite.config.ts).
import { serve } from '../../lib/calc/host';
import { SIM_MARKER, simForecast } from './simCompute';

serve(simForecast, SIM_MARKER);
