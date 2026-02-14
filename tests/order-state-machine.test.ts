import { describe, it, expect } from 'vitest';
import { canTransition, getValidTransitions } from '../src/services/order-state-machine.js';
import type { OrderStatus } from '../src/types/index.js';

describe('order-state-machine', () => {
  // --- Transitions valides (6) --- //

  describe('transitions valides', () => {
    it('autorise created → paid (paiement OK)', () => {
      expect(canTransition('created', 'paid')).toBe(true);
    });

    it('autorise created → cancelled (annulation utilisateur)', () => {
      expect(canTransition('created', 'cancelled')).toBe(true);
    });

    it('autorise paid → prepared (préparation)', () => {
      expect(canTransition('paid', 'prepared')).toBe(true);
    });

    it('autorise paid → cancelled (annulation avant préparation)', () => {
      expect(canTransition('paid', 'cancelled')).toBe(true);
    });

    it('autorise prepared → shipped (expédition)', () => {
      expect(canTransition('prepared', 'shipped')).toBe(true);
    });
  });

  // --- Transitions invalides (I2) --- //

  describe('transitions invalides (I2)', () => {
    it('interdit created → prepared (pas payé)', () => {
      expect(canTransition('created', 'prepared')).toBe(false);
    });

    it('interdit created → shipped (pas payé ni préparé)', () => {
      expect(canTransition('created', 'shipped')).toBe(false);
    });

    it('interdit paid → created (retour en arrière)', () => {
      expect(canTransition('paid', 'created')).toBe(false);
    });

    it('interdit paid → shipped (pas préparé)', () => {
      expect(canTransition('paid', 'shipped')).toBe(false);
    });

    it('interdit prepared → created (retour en arrière)', () => {
      expect(canTransition('prepared', 'created')).toBe(false);
    });

    it('interdit prepared → paid (retour en arrière)', () => {
      expect(canTransition('prepared', 'paid')).toBe(false);
    });

    it('interdit prepared → cancelled (I17 : trop tard)', () => {
      expect(canTransition('prepared', 'cancelled')).toBe(false);
    });
  });

  // --- États finaux --- //

  describe('états finaux (aucune sortie)', () => {
    const finalStates: OrderStatus[] = ['shipped', 'cancelled'];
    const allStates: OrderStatus[] = [
      'created',
      'paid',
      'prepared',
      'shipped',
      'cancelled',
    ];

    for (const finalState of finalStates) {
      for (const target of allStates) {
        if (target === finalState) continue;
        it(`interdit ${finalState} → ${target}`, () => {
          expect(canTransition(finalState, target)).toBe(false);
        });
      }
    }
  });

  // --- Auto-transitions interdites --- //

  describe('auto-transitions interdites', () => {
    const allStates: OrderStatus[] = [
      'created',
      'paid',
      'prepared',
      'shipped',
      'cancelled',
    ];

    for (const state of allStates) {
      it(`interdit ${state} → ${state}`, () => {
        expect(canTransition(state, state)).toBe(false);
      });
    }
  });

  // --- getValidTransitions --- //

  describe('getValidTransitions', () => {
    it('retourne paid et cancelled pour created', () => {
      const transitions = getValidTransitions('created');
      expect(transitions).toContain('paid');
      expect(transitions).toContain('cancelled');
      expect(transitions).toHaveLength(2);
    });

    it('retourne prepared et cancelled pour paid', () => {
      const transitions = getValidTransitions('paid');
      expect(transitions).toContain('prepared');
      expect(transitions).toContain('cancelled');
      expect(transitions).toHaveLength(2);
    });

    it('retourne shipped pour prepared', () => {
      const transitions = getValidTransitions('prepared');
      expect(transitions).toEqual(['shipped']);
    });

    it('retourne tableau vide pour shipped (état final)', () => {
      expect(getValidTransitions('shipped')).toEqual([]);
    });

    it('retourne tableau vide pour cancelled (état final)', () => {
      expect(getValidTransitions('cancelled')).toEqual([]);
    });
  });

  // --- Fonction pure --- //

  describe('fonction pure', () => {
    it('retourne le même résultat pour les mêmes inputs', () => {
      const r1 = canTransition('created', 'paid');
      const r2 = canTransition('created', 'paid');
      expect(r1).toBe(r2);
    });
  });
});