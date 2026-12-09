import type { Type } from 'ts-gems';
import type { TypeResolver, TypeThunk } from '../orm.type.js';
import { AssociationNode } from './association-node.js';

/**
 * Builds the list of {@link AssociationNode}s, one per hop, for a `@Link`
 * declaration. `@Link().toOne()` and `.toMany()` use it; you do not need it
 * directly.
 */
export class LinkChain<T> {
  /** The first hop in the chain. */
  first: AssociationNode;
  /** The last hop added. `where()` applies to it, and the next hop is added after it. */
  current: AssociationNode;

  /**
   * @param target - The entity the first hop points to.
   * @param targetKey - The target key property of the first hop. Resolved if omitted.
   * @param sourceKey - The source key property of the first hop. Resolved if omitted.
   * @param many - Whether the first hop is a to-many relation.
   */
  constructor(
    /** The entity the first hop points to. */
    public target: TypeThunk<T>,
    targetKey?: keyof T,
    sourceKey?: string,
    many?: boolean,
  ) {
    this.first = this.current = new AssociationNode('', {
      many,
      target,
      source: null as unknown as Type,
      sourceKey,
      targetKey: targetKey as string,
    });
  }

  /**
   * Adds conditions to the last hop.
   *
   * @param conditions - A condition or an array of conditions, in `Repository` filter syntax.
   * @returns This chain.
   */
  where(conditions: object | object[]): this {
    this.current.conditions = this.current.conditions || [];
    if (Array.isArray(conditions)) this.current.conditions.push(...conditions);
    else this.current.conditions.push(conditions);
    return this;
  }

  /**
   * Adds a to-one hop after the last hop.
   *
   * @param target - The entity the hop points to, or a function that returns it.
   * @param targetColumn - The target key property. Resolved if omitted.
   * @param parentColumn - The key property on the previous hop's target. Resolved if omitted.
   * @returns This chain, typed for the new target.
   */
  linkToOne<K>(
    target: Type<K> | TypeResolver<K>,
    targetColumn?: keyof K,
    parentColumn?: keyof T,
  ): LinkChain<K> {
    return this._newNode(target, targetColumn, parentColumn);
  }

  /**
   * Adds a to-many hop after the last hop.
   *
   * @param target - The entity the hop points to, or a function that returns it.
   * @param targetColumn - The target key property. Resolved if omitted.
   * @param parentColumn - The key property on the previous hop's target. Resolved if omitted.
   * @returns This chain, typed for the new target.
   */
  linkToMany<K>(
    target: Type<K> | TypeResolver<K>,
    targetColumn?: keyof K,
    parentColumn?: keyof T,
  ): LinkChain<K> {
    return this._newNode(target, targetColumn, parentColumn, true);
  }

  /** Appends a new hop after `current`, linking it in and advancing `current` to it. */
  private _newNode<K>(
    target: Type<K> | TypeResolver<K>,
    targetKey?: keyof K,
    parentKey?: keyof T,
    many = false,
  ): LinkChain<K> {
    const child = new AssociationNode(this.current.name, {
      many,
      source: this.current.target,
      target,
      sourceKey: parentKey as string,
      targetKey: targetKey as string,
    });
    child.prior = this.current;
    this.current.next = child;
    this.current = child;
    return this as unknown as LinkChain<K>;
  }
}
