import { effect } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { patchState, signalStore, type } from '@ngrx/signals';
import { addEntity, withEntities } from '@ngrx/signals/entities';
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

  describe('flag maps', () => {
    const config = flaggedEntityConfig({
      entity: type<Todo>(),
      flags: ['selected', 'dirty'],
    });

    function setup() {
      const store = new (signalStore(
        { protectedState: false },
        withFlaggedEntities(config),
      ))();
      patchState(
        store,
        addFlaggedEntity({ id: 1, title: 'a' }, config),
        addFlaggedEntity({ id: 2, title: 'b' }, config),
        flagEntities('selected', 1, config),
      );
      const runs = { selected: 0, dirty: 0 };
      TestBed.runInInjectionContext(() => {
        effect(() => {
          store.selectedFlagMap();
          runs.selected++;
        });
        effect(() => {
          store.dirtyFlagMap();
          runs.dirty++;
        });
      });
      TestBed.flushEffects();
      return { store, runs };
    }

    it('keep their reference when an entity without the flag changes', () => {
      const { store, runs } = setup();
      const selected = store.selectedFlagMap();
      const dirty = store.dirtyFlagMap();

      patchState(
        store,
        updateFlaggedEntity({ id: 2, changes: { title: 'b2' } }, config),
        addFlaggedEntity({ id: 3, title: 'c' }, config),
      );
      TestBed.flushEffects();

      expect(store.selectedFlagMap()).toBe(selected);
      expect(store.dirtyFlagMap()).toBe(dirty);
      expect(runs).toEqual({ selected: 1, dirty: 1 });
    });

    it('notify only the maps that hold a changed entity', () => {
      const { store, runs } = setup();

      patchState(
        store,
        updateFlaggedEntity({ id: 1, changes: { title: 'a2' } }, config),
      );
      TestBed.flushEffects();

      expect(store.selectedFlagMap()[1].title).toBe('a2');
      expect(runs).toEqual({ selected: 2, dirty: 1 });
    });

    it('notify when an entity gains or loses the flag', () => {
      const { store, runs } = setup();

      patchState(store, flagEntities('dirty', 2, config));
      TestBed.flushEffects();
      expect(store.dirtyFlagMap()).toEqual({ 2: { id: 2, title: 'b' } });
      expect(runs).toEqual({ selected: 1, dirty: 2 });

      patchState(store, removeFlaggedEntity(1, config));
      TestBed.flushEffects();
      expect(store.selectedFlagMap()).toEqual({});
      expect(runs).toEqual({ selected: 2, dirty: 2 });
    });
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
