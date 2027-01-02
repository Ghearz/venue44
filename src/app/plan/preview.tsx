import { Redirect, useLocalSearchParams } from 'expo-router';
import { web } from '../../brand/theme';
import { Preview } from '../../exp/host';

/** The website shows the plan before it is saved. The phone apps go straight to their own new-event screen. */
function NativePreview() { const p = useLocalSearchParams<Record<string, string>>(); return <Redirect href={`/plan/new?${new URLSearchParams(p)}` as never} />; }
export default web ? Preview : NativePreview;
