import { healthResponse, setHealthHeaders } from './response';

export default defineEventHandler((event) => {
  setHealthHeaders(event);
  return healthResponse(event, 'pass', {});
});
