import { search } from "../_lib/innovator-lib.mjs";
export const onRequestGet = ({ request }) => search(request, "research");
