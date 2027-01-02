import { web as onWeb } from '../../brand/theme';
import { PrintProduct as KitPrintProduct } from '../../exp/shop';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { c } from '../../brand/theme';
import { useApi } from '../../lib/api';
import { useCart } from '../../lib/cart';
import { go } from '../../lib/nav';
import { useSession } from '../../lib/session';
import { DESIGN_FEE } from '../../shared/catalog';
import { money } from '../../shared/rules';
import { Btn, Chips, Empty, Field, Loading, Page, Problem, T, useWide, Wrap } from '../../ui/kit';
import { Piece } from '../../ui/print';
import { Upload } from '../../ui/upload';
import type { Product } from './index';

function PrintProduct() {
  const { slug } = useLocalSearchParams<{ slug: string }>(), wide = useWide(), cart = useCart(), { user, meta } = useSession();
  const { data, error, reload } = useApi<{ products: Product[] }>('/print'), p = data?.products.find((x) => x.slug === slug);
  const [opt, setOpt] = useState(''), [design, setDesign] = useState<'upload' | 'wild'>('upload'), [art, setArt] = useState<{ id: string; name: string } | null>(null), [brief, setBrief] = useState(''), [err, setErr] = useState('');
  if (error && !data) return <Page><Problem error={error} retry={reload} /></Page>;
  if (!data) return <Page footer={false}><Loading tall /></Page>;
  if (!p) return <Page><Wrap><Empty title="We don’t print that right now"><Btn to="/print">See what we print</Btn></Empty></Wrap></Page>;
  const o = p.options.find((x) => x.id === opt) ?? p.options[0];
  const add = () => {
    if (design === 'upload' && !art) return setErr('Upload your design first');
    if (design === 'wild' && brief.trim().length < 10) return setErr('Tell the designer a little more');
    cart.addPrint({ slug: p.slug, name: p.name, optionId: o.id, optionLabel: o.label, design, artworkId: art?.id ?? null, artworkName: art?.name ?? '', brief });
    go('/cart');
  };
  return (
    <Page><Wrap style={{ paddingTop: 40, flexDirection: wide ? 'row' : 'column', gap: wide ? 64 : 28 }}>
      <View style={{ flex: wide ? 1 : undefined }}><Piece shape={p.shape} ratio={p.ratio} name={p.slug} size={wide ? 440 : 260} /></View>
      <View style={{ flex: wide ? 1 : undefined, gap: 24 }}>
        <View style={{ gap: 8 }}><T v="h1">{p.name}</T><T color={c.soft}>{p.description}</T></View>
        <View style={{ gap: 10 }}><T v="h3">Size or quantity</T><Chips value={o.id} onChange={setOpt} options={p.options.map((x) => ({ id: x.id, label: `${x.label}, ${money(x.priceCents)}` }))} /></View>
        <View style={{ gap: 12 }}><T v="h3">Design</T><Chips value={design} onChange={(x) => { setDesign(x as 'upload'); setErr(''); }} options={[{ id: 'upload', label: 'Upload mine' }, { id: 'wild', label: `Wild Monkey designs it, ${money(DESIGN_FEE)}` }]} />
          {design === 'upload' ? (user ? <><Upload isPrivate pdf label={art ? 'Choose another file' : 'Choose a file'} onDone={(f) => { setArt(f); setErr(''); }} /><T v="small" color={c.soft}>PDF, JPG, PNG or WebP up to 15 MB. Leave a quarter inch clear at the edges. We check every file before it prints.</T></> : <Btn small kind="line" to={`/sign-in?next=/print/${p.slug}`}>Sign in to upload</Btn>)
            : <Field label="What should it look like?" multiline value={brief} onChangeText={setBrief} placeholder="Names, date, colors, the feeling you want" hint="A designer sends a proof. Nothing prints until you approve it." />}
        </View>
        {err ? <T role="alert" color={c.bad}>{err}</T> : null}
        {meta.paymentsOn ? <Btn onPress={add}>{`Add to cart, ${money(o.priceCents + (design === 'wild' ? DESIGN_FEE : 0))}`}</Btn>
          : <><T v="small" color={c.soft}>Online checkout isn’t open yet. Ask for this and we’ll send a proof and a price by email.</T><Btn to={`/start?note=${encodeURIComponent(`Print: ${p.name}, ${o.label}${design === 'wild' ? `, Wild Monkey design. ${brief}` : ', I have my own design'}`)}`}>Ask for a quote</Btn></>}
      </View>
    </Wrap></Page>
  );
}

export default onWeb ? KitPrintProduct : PrintProduct;
