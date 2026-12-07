import { z } from 'zod';

const enteroPositivo = z.number().int().positive().max(2147483647);
const idPath = z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(enteroPositivo);
const lineaSchema = z.object({
    idMedicamento: enteroPositivo,
    cantidadPedida: enteroPositivo
}).strict();
const ordenSchema = z.object({
    idProveedorLaboratorio: enteroPositivo,
    detalles: z.array(lineaSchema).min(1)
}).strict().superRefine(({ detalles }, contexto) => {
    const ids = detalles.map(({ idMedicamento }) => idMedicamento);
    if (new Set(ids).size !== ids.length) {
        contexto.addIssue({ code: 'custom', message: 'No se puede repetir un medicamento en la orden',
            path: ['detalles'] });
    }
});
const idSchema = z.object({ idOrdenCompra: idPath }).strict();
const proveedorSchema = z.object({ idProveedorLaboratorio: idPath }).strict();
const motivoSchema = z.object({ motivo: z.string().trim().min(1).max(255) }).strict();
const emptySchema = z.object({}).strict();

export class ordenCompraValidator {
    static validateCreate(data) { return ordenSchema.safeParse(data); }
    static validateUpdate(data) { return ordenSchema.safeParse(data); }
    static validateId(data) { return idSchema.safeParse(data); }
    static validateProveedor(data) { return proveedorSchema.safeParse(data); }
    static validateMotivo(data) { return motivoSchema.safeParse(data); }
    static validateEmpty(data) { return emptySchema.safeParse(data); }
}
