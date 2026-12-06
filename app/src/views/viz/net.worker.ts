// Web Worker «Партнёров» (Визуализации): partners + netSummary по выборке игр.
import { serve } from '../../lib/calc/host';
import { netCompute } from './netCompute';

serve(netCompute, 'viz_net');
