import { useErrorToast } from '@/sieges/hooks/use-error-toast';
import 'leaflet/dist/leaflet.css';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';
import { MapContainer, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import { z } from 'zod';
import { nodes, siegeNodes } from '@/sieges/data';
import {
  DEFAULT_CENTER,
  DEFAULT_ZOOM,
  GITHUB_TILE_URL,
  MAX_BOUNDS,
  MAX_ZOOM,
  MIN_ZOOM,
  TILE_BOUNDS,
  TILE_NATIVE_ZOOM,
  TILE_URL,
} from '@/sieges/map/constants';
import { snapToBuildGrid } from '@/sieges/map/build-grid';
import { createCastleIcon, createNodeIcon } from '@/sieges/map/icons';
import { userColor } from '@/sieges/map/user-color';
import { nodeName } from '@/sieges/map/names';
import { useBoard } from '@/sieges/hooks/use-board';
import { useDrawTools } from '@/sieges/hooks/use-draw-tools';
import { useMarkerPopup } from '@/sieges/hooks/use-marker-popup';
import { useMarkerLink } from '@/sieges/hooks/use-marker-link';
import { useMapImport } from '@/sieges/hooks/use-map-import';
import { useCloud } from '@/sieges/hooks/use-cloud';
import { FollowButton } from '@/sieges/components/map/follow-button';
import { AuthorLayer } from '@/sieges/components/map/author-layer';
import { useLayerVisibility } from '@/sieges/hooks/use-layer-visibility';
import { useLiveView } from '@/sieges/hooks/use-live-view';
import { useStored } from '@/sieges/hooks/use-stored';
import { NodeMarkersLayer, RegionHighlightLayer } from '@/sieges/components/map/node-layers';
import { UserMarkersLayer } from '@/sieges/components/map/user-markers-layer';
import { MarkerWindow } from '@/sieges/components/map/marker-window';
import { BordersMenu } from '@/sieges/components/map/borders-menu';
import { BordersLayer } from '@/sieges/components/map/borders-layer';
import { DEFAULT_BORDER_KINDS } from '@/sieges/map/borders';
import { BuildGridLayer } from '@/sieges/components/map/build-grid-layer';
import { DrawingLayer } from '@/sieges/components/map/drawing-layer';
import { DrawInput } from '@/sieges/components/map/draw-input';
import { DrawToolbar } from '@/sieges/components/map/draw-toolbar';
import { TextEditor } from '@/sieges/components/map/text-editor';
import { LayersMenu } from '@/sieges/components/map/layers-menu';
import { ZoomButtons } from '@/sieges/components/map/zoom-buttons';
import { MapsPanel } from '@/sieges/components/map/maps-panel';
import { MapDrop } from '@/sieges/components/map/map-drop';
import { MapImport } from '@/sieges/components/map/map-import';
import { HotkeysDialog } from '@/sieges/components/hotkeys-dialog';
import { ConfirmDialog } from '@/sieges/components/confirm-dialog';
import { Loader } from '@/sieges/components/loader';

const selectedNodeSchema = z.number().nullable();

interface SiegeMapProps {
  /** Окно с клавишами; показывает только доступные сейчас. */
  isHelpOpen: boolean;
  onHelpOpenChange: (open: boolean) => void;
}

function SiegeMap({ isHelpOpen, onHelpOpenChange }: SiegeMapProps) {
  const sidebar = useSidebar();
  const isMapsOpen = sidebar.isMobile ? sidebar.openMobile : sidebar.open;
  const { t } = useTranslation();
  const [map, setMap] = useState<L.Map | null>(null);
  // Leaflet redraws vectors only when a drag ends: a screen of spare on every side keeps the shading of a region and
  // the drawings from being cut off meanwhile.
  const [renderer] = useState(() => L.svg({ padding: 1 }));
  // The sidebar takes a part of the width from the map, and Leaflet only watches the window.
  useEffect(() => {
    if (!map) return;
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  const board = useBoard();
  const { markers, drawings, addMarker, updateMarker, undo, redo } = board;
  const tools = useDrawTools({ undo, redo });
  const { color, size, stamp, textDraft, setTextDraft, selectTool } = tools;
  // На чужой карте только двигаемся: выбранный раньше инструмент не действует.
  const { readOnly } = board;
  const tool = readOnly ? 'pan' : tools.tool;
  const activeTool = readOnly ? null : tools.activeTool;
  const cloud = useCloud(board);
  const [layers, setLayerVisible] = useLayerVisibility();
  const [borderKinds, setBorderKinds] = useStored('border-kinds', DEFAULT_BORDER_KINDS, {
    schema: z.object({ node: z.boolean(), territory: z.boolean(), old: z.boolean() }),
  });
  const [selectedNodeId, setSelectedNodeId] = useStored<number | null>('selected-node', null, {
    schema: selectedNodeSchema,
  });

  const [snap, setSnap] = useStored('snap-to-grid', true, { schema: z.boolean() });
  const [githubTiles, setGithubTiles] = useStored('github-tiles', false, { schema: z.boolean() });
  /** Куда встанет маркер, поставленный или перетащенный в эту точку. */
  const place = (position: { lat: number; lng: number }) => (snap ? snapToBuildGrid(position) : position);

  const markerPopup = useMarkerPopup(markers);

  const live = useLiveView(map, board, {
    tool,
    markerPopup,
    node: selectedNodeId,
    layers,
    text: textDraft,
  });
  const { author, follow, sharedId, setZoomed, setTyped } = live;
  const { stream, layers: shownLayers, node: shownNodeId, popup: shownPopup } = live;
  const shownMarker = markers.find((m) => m.id === shownPopup?.id);
  const selectedArea = [...nodes, ...siegeNodes].find((node) => node.id === shownNodeId && node.polygon.length > 2);
  useMarkerLink(map, markers, shownMarker?.id, markerPopup.open);
  // Подписи зависят от языка: при его смене `t` меняется, и иконки собираются заново.
  const nodeIcon = useCallback((node: { id: number }) => createNodeIcon(nodeName(t, 'node', node.id)), [t]);
  const castleIcon = useCallback((node: { id: number }) => createCastleIcon(nodeName(t, 'siege', node.id)), [t]);
  const handleNodeClick = useCallback(
    (nodeId: number) => setSelectedNodeId((prev) => (prev === nodeId ? null : nodeId)),
    [setSelectedNodeId],
  );

  const [isClearing, setIsClearing] = useState(false);
  /** Чужая карта на подходе: открытые окна этой пора закрыть. */
  const importer = useMapImport(board, () => {
    markerPopup.close();
    setTextDraft(null);
  });

  useErrorToast(
    board.storageFailed
      ? t('storage_failed')
      : board.syncFailed
        ? t('cloud.sync_failed')
        : board.openFailed
          ? t('cloud.open_failed')
          : null,
    true,
  );

  return (
    <>
      <div className="relative isolate min-h-0 min-w-0 flex-1">
        {/* isolate: z-index слоёв Leaflet не должен перекрывать панели и диалоги. */}
        <div className="absolute inset-0 isolate" inert={!!stream}>
          <MapContainer
            ref={setMap}
            renderer={renderer}
            zoomControl={false}
            attributionControl={false}
            crs={L.CRS.Simple}
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            maxBounds={MAX_BOUNDS}
            maxBoundsViscosity={1.0}
            doubleClickZoom={false}
            className="h-full w-full"
          >
            <DrawingLayer drawings={drawings} />
            {activeTool && (
              <DrawInput
                key={activeTool}
                tool={activeTool}
                color={color}
                size={size}
                board={board}
                onDraw={board.addDrawing}
                onErase={board.remove}
                onText={(at, screen) => {
                  if (!textDraft) setTyped('');
                  setTextDraft((draft) => draft ?? { at, screen });
                }}
                onStamp={(at) => addMarker({ ...stamp, position: place({ lat: at[0], lng: at[1] }), draggable: true })}
              />
            )}
            {shownLayers.nodeRegions && <RegionHighlightLayer nodes={nodes} selectedNodeId={shownNodeId} />}
            {shownLayers.nodes && (
              <NodeMarkersLayer nodes={nodes} createIcon={nodeIcon} onNodeClick={handleNodeClick} />
            )}
            {shownLayers.siegeRegions && (
              <RegionHighlightLayer nodes={siegeNodes} selectedNodeId={shownNodeId} dashed />
            )}
            {shownLayers.siegeNodes && (
              <NodeMarkersLayer nodes={siegeNodes} createIcon={castleIcon} onNodeClick={handleNodeClick} />
            )}
            {shownLayers.borders && <BordersLayer kinds={borderKinds} />}
            {author && <AuthorLayer author={author} color={color} size={size} />}
            <UserMarkersLayer
              markers={markers}
              readOnly={readOnly}
              edited={
                author?.object
                  ? { id: author.object, editor: { name: author.user.name, color: userColor(author.user.id) } }
                  : undefined
              }
              openedId={shownPopup?.id ?? null}
              onOpenCard={(id) => markerPopup.toggle({ id, kind: 'card' })}
              onOpenEditor={(id) => markerPopup.toggle({ id, kind: 'editor' })}
              onMove={(id, position) => updateMarker(id, { position: place(position) })}
            />
            {shownLayers.buildGrid && <BuildGridLayer area={selectedArea} />}
            {shownPopup && shownMarker && !activeTool && (
              <MarkerWindow
                marker={shownMarker}
                kind={shownPopup.kind}
                board={board}
                onOpenCard={() => markerPopup.open({ id: shownMarker.id, kind: 'card' })}
                onClose={markerPopup.close}
                stream={stream ? { image: stream.image ?? null, stop: follow.stop } : undefined}
                onZoom={setZoomed}
              />
            )}
            <TileLayer
              noWrap
              bounds={TILE_BOUNDS}
              url={githubTiles ? GITHUB_TILE_URL : TILE_URL}
              maxNativeZoom={TILE_NATIVE_ZOOM}
            />
          </MapContainer>
        </div>

        {/* Снизу по центру; настройки инструмента раскрываются над самой панелью. */}
        <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex flex-col-reverse items-center gap-1">
          <DrawToolbar
            tool={tool}
            onTool={selectTool}
            color={color}
            onColor={tools.setColor}
            size={size}
            onSize={tools.setSize}
            stamp={stamp}
            onStamp={tools.setStamp}
            readOnly={readOnly}
            canUndo={board.canUndo}
            canRedo={board.canRedo}
            onUndo={undo}
            onRedo={redo}
            onClear={() => setIsClearing(true)}
            onHelp={() => onHelpOpenChange(true)}
          >
            {readOnly && sharedId && <FollowButton following={follow.following} onToggle={follow.toggle} />}
            {!stream && (
              <LayersMenu
                visibility={layers}
                onLayerToggle={setLayerVisible}
                snap={snap}
                onSnapToggle={setSnap}
                githubTiles={githubTiles}
                onGithubTilesToggle={setGithubTiles}
              />
            )}
          </DrawToolbar>
        </div>
        {textDraft && !readOnly && (
          <TextEditor
            draft={textDraft}
            color={color}
            size={size}
            onType={setTyped}
            onCancel={() => setTextDraft(null)}
            onSubmit={(text) => {
              board.addDrawing({ type: 'text', color, size, points: [textDraft.at], text });
              setTextDraft(null);
            }}
          />
        )}

        {map && <ZoomButtons map={map} disabled={!!stream} />}
        {!stream && (
          <BordersMenu
            shown={layers.borders}
            onShownChange={(shown) => setLayerVisible('borders', shown)}
            kinds={borderKinds}
            onKindsChange={setBorderKinds}
          />
        )}
        {!isMapsOpen && (
          <Button
            variant="outline"
            size="sm"
            className="absolute top-2.5 right-2.5 z-10 bg-popover/90 shadow backdrop-blur"
            onClick={sidebar.toggleSidebar}
          >
            <FolderOpen /> {t('maps.title')}
          </Button>
        )}
      </div>

      {(!board.mapId || board.opening) && <Loader label={t(board.otherTab ? 'loading.other_tab' : 'loading.maps')} />}
      <HotkeysDialog
        open={isHelpOpen}
        onOpenChange={onHelpOpenChange}
        mode={stream ? 'stream' : readOnly ? 'view' : 'edit'}
      />
      <MapDrop onFile={(file) => void importer.openFile(file)} onWrongFile={importer.fail} />
      <MapImport importer={importer} />
      <ConfirmDialog
        open={isClearing}
        text={t('clear_all_confirm')}
        confirmLabel={t('clear')}
        onConfirm={() => {
          board.clear();
          setIsClearing(false);
        }}
        onCancel={() => setIsClearing(false)}
      />
      <MapsPanel board={board} importer={importer} cloud={cloud} />
    </>
  );
}

export { SiegeMap };
