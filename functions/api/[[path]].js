import { jsonResp } from "../../shared/api-utils.js";

export async function onRequest() {
  return jsonResp({ ok: false, error: "接口不存在" }, 404);
}
