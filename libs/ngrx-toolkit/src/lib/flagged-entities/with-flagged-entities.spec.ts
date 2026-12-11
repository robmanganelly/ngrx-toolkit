import { effect } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { patchState, signalStore, type } from '@ngrx/signals';
import { addEntity, withEntities } from '@ngrx/signals/entities';
import * as devMode from '../immutable-state/is-dev-mode';
import { flaggedEntityConfig } from './config';
import {
  addFlaggedEntity,
  removeFlaggedEntity,
  updateFlaggedEntity,
} from './entity-updaters';
import { flagEntities } from './flag-updaters';
import { withFlaggedEntities } from './with-flagged-entities';

type Todo = { id: number; title: string };

describe('withFlaggedEntities', () => {
  it('starts empty', () => {
    const config = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected', 'dirty'],
    });
    const store = new (signalStore(withFlaggedEntities(config)))();

    expect(store.flaggedEntityMap()).toEqual({});
    expect(store.flaggedIds()).toEqual([]);
    expect(store.flaggedEntities()).toEqual([]);
    expect(store.selectedFlagIds()).toEqual([]);
    expect(store.dirtyFlagIds()).toEqual([]);
    expect(store.selectedFlagMap()).toEqual({});
    expect(store.dirtyFlagMap()).toEqual({});
  });

  it('prefixes every member with the collection', () => {
    const config = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected'],
      collection: 'todo',
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();

    patchState(
      store,
      addFlaggedEntity({ id: 1, title: 'a' }, config),
      flagEntities('selected', 1, config),
    );

    expect(store.todoFlaggedEntityMap()).toEqual({ 1: { id: 1, title: 'a' } });
    expect(store.todoFlaggedIds()).toEqual([1]);
    expect(store.todoFlaggedEntities()).toEqual([{ id: 1, title: 'a' }]);
    expect(store.todoSelectedFlagIds()).toEqual([1]);
    expect(store.todoSelectedFlagMap()).toEqual({ 1: { id: 1, title: 'a' } });
  });

  it('keeps two collections independent', () => {
    const todos = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected'],
      collection: 'todo',
    });
    const users = flaggedEntityConfig({
      entity: type<{ id: number }>(),
      flags: ['selected'],
      collection: 'user',
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(todos),
      withFlaggedEntities(users),
    );
    const store = new Store();

    patchState(
      store,
      addFlaggedEntity({ id: 1, title: 'a' }, todos),
      flagEntities('selected', 1, todos),
    );

    expect(store.todoSelectedFlagIds()).toEqual([1]);
    expect(store.userFlaggedIds()).toEqual([]);
    expect(store.userSelectedFlagIds()).toEqual([]);
  });

  it('shares a collection name with withEntities', () => {
    const config = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected'],
      collection: 'todo',
    });
    const Store = signalStore(
      { protectedState: false },
      withEntities({ entity: type<Todo>(), collection: 'todo' }),
      withFlaggedEntities(config),
    );
    const store = new Store();

    patchState(
      store,
      addEntity({ id: 1, title: 'ngrx' }, { collection: 'todo' }),
      addFlaggedEntity({ id: 2, title: 'toolkit' }, config),
    );

    expect(store.todoEntities()).toEqual([{ id: 1, title: 'ngrx' }]);
    expect(store.todoFlaggedEntities()).toEqual([{ id: 2, title: 'toolkit' }]);
  });

  describe('member collisions', () => {
    const ab = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['c'],
      collection: 'aB',
    });
    const a = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['bC'],
      collection: 'a',
    });

    afterEach(() => jest.restoreAllMocks());

    it('throws in dev mode when two collections generate the same member', () => {
      const Store = signalStore(
        withFlaggedEntities(ab),
        withFlaggedEntities(a),
      );

      expect(() => new Store()).toThrow(
        '@ngrx-toolkit/core: withFlaggedEntities cannot add member "aBCFlagIds": the store already has a member with that name. Rename the collection or the flag.',
      );
    });

    it('throws in dev mode for the same collection added twice', () => {
      const Store = signalStore(
        withFlaggedEntities(ab),
        withFlaggedEntities(ab),
      );

      expect(() => new Store()).toThrow(
        /cannot add member "aBFlaggedEntityMap"/,
      );
    });

    it('leaves the check out of stores defined in production mode', () => {
      jest.spyOn(devMode, 'isDevMode').mockReturnValue(false);
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      const Store = signalStore(
        withFlaggedEntities(ab),
        withFlaggedEntities(a),
      );

      expect(() => new Store()).not.toThrow();
    });
  });

  it('checks a hand-built config in dev mode', () => {
    expect(() =>
      withFlaggedEntities({
        entity: type<Todo>(),
        flags: ['Selected'] as unknown as ['selected'],
      }),
    ).toThrow(/not a valid identifier/);
  });

  it('notifies flag-map readers when a flagged entity changes', () => {
    const config = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected'],
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();
    patchState(
      store,
      addFlaggedEntity({ id: 1, title: 'a' }, config),
      flagEntities('selected', 1, config),
    );

    patchState(
      store,
      updateFlaggedEntity({ id: 1, changes: { title: 'b' } }, config),
    );
    expect(store.selectedFlagMap()[1].title).toBe('b');

    patchState(store, removeFlaggedEntity(1, config));
    expect(store.selectedFlagMap()).toEqual({});
  });

  it('does not notify when an updater changes nothing', () => {
    const config = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected'],
    });
    const Store = signalStore(
      { protectedState: false },
      withFlaggedEntities(config),
    );
    const store = new Store();
    const todo = { id: 1, title: 'a' };
    patchState(store, addFlaggedEntity(todo, config));

    let runs = 0;
    TestBed.runInInjectionContext(() =>
      effect(() => {
        store.flaggedEntityMap();
        store.flaggedIds();
        store.selectedFlagIds();
        runs++;
      }),
    );
    TestBed.flushEffects();
    expect(runs).toBe(1);

    patchState(
      store,
      addFlaggedEntity(todo, config),
      flagEntities('selected', 9, config),
      updateFlaggedEntity({ id: 1, changes: { title: 'a' } }, config),
    );
    TestBed.flushEffects();
    expect(runs).toBe(1);
  });
});
