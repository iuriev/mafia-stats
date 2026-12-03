import { json } from '../_lib/auth.js';
export const onRequestGet = ({ data }) => json({ owner: !!data.owner });
