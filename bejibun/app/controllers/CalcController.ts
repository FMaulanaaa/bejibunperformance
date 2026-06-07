import BaseController from "@bejibun/core/bases/BaseController";

export default class CalcController extends BaseController {
    public async calc(request: Bun.BunRequest): Promise<Response> {
        const body = await super.parse(request);
        const n1 = Number(body?.number1);
        const n2 = Number(body?.number2);

        if (!Number.isFinite(n1) || !Number.isFinite(n2)) {
            return super.response
                .setStatus(400)
                .setMessage("number1 and number2 must be finite numbers")
                .send();
        }

        return super.response.setData({
            plus: n1 + n2,
            minus: n1 - n2,
            multiply: n1 * n2,
            divide: n2 !== 0 ? n1 / n2 : null,
        }).send();
    }
}
