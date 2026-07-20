export const ORCHESTRATOR_GRAMMAR = `
root ::= tool-call | done-call

tool-call ::= "{" ws "\\"action\\"" ws ":" ws "\\"tool\\"" ws "," ws "\\"tool\\"" ws ":" ws tool-name ws "," ws "\\"params\\"" ws ":" ws object ws "}"
done-call ::= "{" ws "\\"action\\"" ws ":" ws "\\"done\\"" ws "," ws "\\"message\\"" ws ":" ws string ws "}"

tool-name ::= "\\"buscar_cliente\\"" | "\\"crear_cliente\\"" | "\\"actualizar_cliente\\"" | "\\"eliminar_cliente\\"" |
              "\\"buscar_inventario\\"" | "\\"crear_producto\\"" | "\\"actualizar_stock\\"" | "\\"eliminar_producto\\"" |
              "\\"registrar_venta\\"" | "\\"consultar_venta\\"" |
              "\\"registrar_compra\\"" | "\\"consultar_compra\\""

object ::= "{" ws ( pair ( "," ws pair )* )? ws "}"
pair ::= string ws ":" ws value
value ::= string | number | object | array | "true" | "false" | "null"
array ::= "[" ws ( value ( "," ws value )* )? ws "]"
string ::= "\\"" ( [^"\\\\] | "\\\\" . )* "\\""
number ::= ("-"? [0-9]+ ("." [0-9]+)?) | ("-"? [0-9]+)
ws ::= [ \\t\\n]*
`;