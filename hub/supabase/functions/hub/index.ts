// Entry point of the `hub` edge function. The routes are in handler.ts.
import { handle } from './handler.ts';

Deno.serve((req) => handle(req, (name) => Deno.env.get(name)));
