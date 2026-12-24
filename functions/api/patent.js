import { search } from "../_lib/innovator-lib.mjs";
export const onRequestGet = ({ request, env }) => search(request, "patent", undefined, undefined, env);
