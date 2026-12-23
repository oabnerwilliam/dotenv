-- Fase 2, história 21: a ação "Usar" encerra a reserva (`used`) e grava o evento `used`.

-- AlterEnum
ALTER TYPE "event_type" ADD VALUE 'used';

-- AlterEnum
ALTER TYPE "reservation_end_reason" ADD VALUE 'used';
