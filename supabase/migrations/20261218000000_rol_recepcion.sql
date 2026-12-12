-- Perfil Recepción: atiende la caja del gimnasio (punto de venta). Va en su propia migración porque un
-- valor nuevo de un enum no se puede usar en la misma transacción en que se agrega.
alter type public.rol add value 'recepcion';
