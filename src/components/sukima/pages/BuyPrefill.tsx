'use client';

import React, { type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import Ticket from '../artwork/Ticket';
import styles from './buy.module.css';

import { resolveBuyPrefillFromEntries, type BuyPrefillEntry } from '@/lib/sukima/offerView';

function usePrefillOrder(entries: readonly BuyPrefillEntry[]) {
  const params = useSearchParams();
  return resolveBuyPrefillFromEntries(entries, {
    product: params.get('product'),
    variant: params.get('variant'),
    spec: params.get('spec'),
  });
}

/** 订单票据：仅当查询串包含 product/variant/spec 时在水合后补上。 */
export function BuyOrderSlip({ entries }: { entries: readonly BuyPrefillEntry[] }): ReactNode {
  const prefill = usePrefillOrder(entries);
  if (!prefill) return null;
  return (
    <Ticket className={styles.slip} head={<p className={styles.slipHead}>{'订单'}</p>}>
      <ul className={`${styles.slipRows} wc-mono`}>
        <li>{`作品：${prefill.product}`}</li>
        <li>{`款式：${prefill.variant}`}</li>
        <li>{`规格：${prefill.spec}`}</li>
      </ul>
        <p className={`${styles.slipAmount} wc-mono`}>
        {`待支付金额: ¥ ${prefill.price.toFixed(2)}`}
      </p>
    </Ticket>
  );
}

/** 邮件模板正文：无查询串时直接展示服务端渲染的默认模板（children）。 */
export function BuyEmailTemplate({
  entries,
  children,
}: {
  entries: readonly BuyPrefillEntry[];
  children: ReactNode;
}): ReactNode {
  const prefill = usePrefillOrder(entries);
  if (!prefill) return children;
  return (
    <>
      <p><strong>{"邮件标题："}</strong><>{"【"}{prefill.product}{"购买】你的QQ号 + "}{prefill.spec}</></p>
      <p><strong>{"邮件正文："}</strong></p>
      <p>{"购买规格"}</p>
      <p><>{"作品："}{prefill.product}</></p>
      <p><>{"款式："}{prefill.variant}</></p>
      <p><>{"规格："}{prefill.spec}</></p>
      <p>{"数量：1"}</p>
      <p>--------------------------------</p>
      <p>{"收货信息："}</p>
      <p>{"姓名："}</p>
      <p>{"电话："}</p>
      <p>{"地址："}</p>
    </>
  );
}
