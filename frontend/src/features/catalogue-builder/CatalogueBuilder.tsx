'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { ArrowDownToLine, ChevronLeft, CircleHelp, Eye, Pointer, LayoutTemplate, Plus, Printer, Save, Search, Trash2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { catalogueService } from '@/services/catalogueService';
import { useTranslation } from '@/context';
import { setPdfBasket, usePdfBasket } from '@/features/catalogue';
import { ClientLogo, useClients } from '@/features/clients';
import type { CatalogueDesign, CatalogueMedia } from '@/features/catalogue';
import styles from './builder.module.css';
import { BuilderGuide } from './BuilderGuide';
import { LayoutThumb } from './LayoutThumb';
import { asUnit, sizeInUnit, thicknessInUnit } from './utils/units';
import { chooseSaveTarget, createCataloguePdf, pdfFileName, type PdfSaveTarget } from './utils/cataloguePdf';

type Section = 'story' | 'index' | 'subIndex' | 'design' | 'divider' | 'technical' | 'contact';
type ProductFacet = 'collection' | 'surface' | 'size' | 'body';

const productFacets: ProductFacet[] = ['collection', 'surface', 'size', 'body'];
const allFacetLabels: Record<ProductFacet, string> = {
  collection: 'allCollections',
  surface: 'allSurfaces',
  size: 'allSizes',
  body: 'allBodies',
};

const openingPages = Array.from({ length: 10 }, (_, index) =>
  `/catalogue-themes/endless-2026/opening-${String(index + 1).padStart(2, '0')}.jpg`,
);
const fullBodyPages = Array.from({ length: 10 }, (_, index) =>
  `/catalogue-themes/fullbody-2400/story-${String(index + 1).padStart(2, '0')}.jpg`,
);
const masterPages = Array.from({ length: 4 }, (_, index) =>
  `/catalogue-themes/master-600x1200/story-${String(index + 1).padStart(2, '0')}.jpg`,
);
// Collection story pages rendered from the supplied PDFs: a portrait cover followed by landscape pages.
// lightCover: the cover is white, so a client's coloured logo is used there instead of the white one.
const collectionStory = (id: string, label: string, count: number, lightCover = false) => {
  const pages = Array.from({ length: count }, (_, index) => `/catalogue-themes/${id}/story-${String(index + 1).padStart(2, '0')}.jpg`);
  return { id, src: pages[0], label, count, pages, portraitFirst: true, clientLogoOnCover: true, lightCover };
};
const technicalPages = Array.from({ length: 4 }, (_, index) =>
  `/catalogue-themes/endless-2026/technical-${String(index + 1).padStart(2, '0')}.jpg`,
);

const storyTemplates = [
  {
    id: 'endless-2026',
    src: openingPages[0],
    label: 'endlessStoryName',
    count: openingPages.length,
    pages: openingPages,
    portraitFirst: true,
    clientLogoOnCover: true,
  },
  {
    id: 'fullbody-2400',
    src: fullBodyPages[0],
    label: 'fullBodyStoryName',
    count: fullBodyPages.length,
    pages: fullBodyPages,
    portraitFirst: true,
    clientLogoOnCover: true,
  },
  {
    // Every page is landscape, and the cover already carries the Flais logo where a client logo would go.
    id: 'master-600x1200',
    src: masterPages[0],
    label: 'masterStoryName',
    count: masterPages.length,
    pages: masterPages,
    portraitFirst: false,
    clientLogoOnCover: false,
  },
  collectionStory('fabrela-2400', 'fabrelaStoryName', 9),
  collectionStory('cosmostone-2400', 'cosmostoneStoryName', 7),
  collectionStory('marmoris-2400', 'marmorisStoryName', 7),
  collectionStory('ravello-2400', 'ravelloStoryName', 7),
  collectionStory('venezia-2400', 'veneziaStoryName', 7),
  collectionStory('glass-1600', 'glassStoryName', 4, true),
  collectionStory('extramax-2400', 'extraMaxStoryName', 9),
];

// Wide tile index: the tile grid page with landscape boxes, 6 across and 4 rows; more designs continue on the next page.
const framedIndexPageCapacity = 24;
const indexTemplates = [
  { id: 'tile-index', label: 'tileIndexName' },
  { id: 'round-index', label: 'roundIndexName' },
  { id: 'framed-index', label: 'framedIndexName' },
];

const designTemplates = [
  { id: 'balanced-design', label: 'balancedDesignName' },
  { id: 'fullbody-design', label: 'fullBodyDesignName' },
  { id: 'darkpanel-design', label: 'darkPanelDesignName' },
  { id: 'hanging-design', label: 'hangingDesignName' },
];

const layouts: Record<Section, string[]> = {
  story: storyTemplates.map((template) => template.id),
  index: indexTemplates.map((template) => template.id),
  subIndex: [],
  design: designTemplates.map((template) => template.id),
  divider: [],
  technical: ['endless-technical'],
  contact: ['flais-contact'],
};

const sectionKeys: Record<Section, string> = {
  story: 'storySection',
  index: 'indexSection',
  subIndex: 'subIndexSection',
  design: 'designSection',
  divider: 'dividerSection',
  technical: 'technicalSection',
  contact: 'contactSection',
};

const indexPageCapacity = 42;
// The tile-grid index (Flais Marvel V17 reference) fits 8 columns × 2 rows per page.
const tileIndexPageCapacity = 16;

// "ASH FORD BEIGE-EN" -> ["ASH FORD", "BEIGE-EN"]: the last word goes on the second line, as in the reference.
function splitIndexName(name: string): [string, string] | [string] {
  const at = name.trim().lastIndexOf(' ');
  return at > 0 ? [name.slice(0, at), name.slice(at + 1)] : [name];
}

function getIndexGridStyle(productCount: number) {
  const columns = Math.min(7, productCount);
  const rows = Math.ceil(productCount / columns);
  const swatchSize = Math.min(24, Math.max(16, 120 / rows - 4));

  return {
    gridTemplateColumns: `repeat(${columns}, minmax(0, 34mm))`,
    gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
    justifyContent: 'start',
    '--index-swatch-size': `${swatchSize}mm`,
  } as CSSProperties;
}

export function CatalogueBuilder() {
  const router = useRouter();
  const { t } = useTranslation();
  const [products, setProducts] = useState<CatalogueDesign[]>([]);
  const basket = usePdfBasket();
  // A History preview shows that catalogue's own designs; otherwise the builder works on the PDF basket from the Product list.
  const [previewSelected, setPreviewSelected] = useState<string[] | null>(null);
  const selected = previewSelected ?? basket.ids;
  const setSelected = (next: string[] | ((current: string[]) => string[])) => {
    if (previewSelected) setPreviewSelected((current) => (typeof next === 'function' ? next(current ?? []) : next));
    else setPdfBasket(next);
  };
  const [query, setQuery] = useState('');
  const [productFilters, setProductFilters] = useState<Record<ProductFacet, string>>({
    collection: '',
    surface: '',
    size: '',
    body: '',
  });
  const [sortOrder, setSortOrder] = useState<'az' | 'za'>('az');
  const [name, setName] = useState('');
  const [remarks, setRemarks] = useState('');
  const clients = useClients();
  const [client, setClient] = useState('');
  const selectedClient = clients.find((item) => item.id === client);
  const coverLogoId = selectedClient ? selectedClient.whiteLogoId || selectedClient.logoId : '';
  const [publicCatalogue, setPublicCatalogue] = useState(false);
  const [logo, setLogo] = useState(true);
  const [dividers, setDividers] = useState(true);
  const [unit, setUnit] = useState('mm');
  const quality = 'Print quality';
  const [preview, setPreview] = useState(false);
  const [hasPreviewed, setHasPreviewed] = useState(false);
  const [guideHidden, setGuideHidden] = useState(true);
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        setGuideHidden(localStorage.getItem('tile-catalogue-builder-guide-hidden-v1') === 'true');
      } catch {
        setGuideHidden(false);
      }
    });
  }, []);
  useEffect(() => {
    if (preview) setHasPreviewed(true);
  }, [preview]);
  const setGuide = (hidden: boolean) => {
    setGuideHidden(hidden);
    try {
      localStorage.setItem('tile-catalogue-builder-guide-hidden-v1', String(hidden));
    } catch {
      // The choice then lasts only for this visit.
    }
  };
  const [viewerOnly, setViewerOnly] = useState(false);
  const [printPending, setPrintPending] = useState(false);
  const [pdfStatus, setPdfStatus] = useState('');
  const saveTarget = useRef<PdfSaveTarget | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    if (/could not|unable|no designs|failed/i.test(notice)) toast.error(notice);
    else if (!notice.endsWith('…')) toast.success(notice);
  }, [notice]);
  const [loading, setLoading] = useState(true);
  const [printRoot, setPrintRoot] = useState<HTMLElement | null>(null);
  const [chosen, setChosen] = useState<Record<Section, string>>({
    story: 'endless-2026',
    index: 'tile-index',
    subIndex: '',
    design: 'balanced-design',
    divider: '',
    technical: 'endless-technical',
    contact: 'flais-contact',
  });
  const [includeIndex, setIncludeIndex] = useState(true);
  const [includeTechnical, setIncludeTechnical] = useState(true);
  const [includeContact, setIncludeContact] = useState(true);

  useEffect(() => {
    let root = document.getElementById('catalogue-print-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'catalogue-print-root';
      document.body.appendChild(root);
    }
    setPrintRoot(root);
    return () => root?.remove();
  }, []);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('preview') === '1') {
      setViewerOnly(true);
      setPreview(true);
    }
  }, []);

  useEffect(() => {
    let live = true;
    catalogueService
      .list()
      .then((items) => {
        if (live) setProducts(items.filter((product) => !product.deletedAt));
      })
      .catch(() => {
        if (live) setNotice('Could not load designs. Please check your connection and try again.');
      })
      .finally(() => {
        if (live) setLoading(false);
      });

    try {
      const saved = JSON.parse(localStorage.getItem('tile-catalogue-builder-v1') || 'null');
      if (saved) {
        setName(saved.name || '');
        setRemarks(saved.remarks || '');
        const savedSelected: string[] = Array.isArray(saved.selected) ? saved.selected : [];
        if (new URLSearchParams(window.location.search).get('preview') === '1') setPreviewSelected(savedSelected);
        // Drafts from before the basket existed: bring their designs in only when the basket is empty.
        else if (savedSelected.length) setPdfBasket((current) => (current.length ? current : savedSelected));
        setChosen((current) => ({
          ...current,
          ...saved.chosen,
          // Drafts saved before templates were removed may name one that no longer exists: fall back to the default.
          story: saved.chosen?.story === '' || layouts.story.includes(saved.chosen?.story) ? saved.chosen.story : current.story,
          index: layouts.index.includes(saved.chosen?.index) ? saved.chosen.index : current.index,
          design: layouts.design.includes(saved.chosen?.design) ? saved.chosen.design : current.design,
          technical: saved.chosen?.technical ?? current.technical,
          contact: saved.chosen?.contact ?? current.contact,
        }));
        setIncludeIndex(
          typeof saved.includeIndex === 'boolean'
            ? saved.includeIndex
            : Array.isArray(saved.selectedIndexPages)
              ? saved.selectedIndexPages.length > 0
              : true,
        );
        setIncludeTechnical(saved.includeTechnical !== false);
        setIncludeContact(saved.includeContact !== false);
        setClient(saved.client || '');
        setPublicCatalogue(!!saved.publicCatalogue);
        setLogo(saved.logo !== false);
        setDividers(saved.dividers !== false);
        setUnit(saved.unit || 'mm');
      }
    } catch {
      // Ignore malformed local drafts and start with the default catalogue order.
    }

    return () => {
      live = false;
    };
  }, []);

  const visible = useMemo(
    () => {
      const filtered = products.filter((product) => {
        const matchesSearch = `${product.name} ${product.alternateName} ${product.extraName} ${product.collection} ${product.size} ${product.surface} ${product.body}`
          .toLowerCase()
          .includes(query.toLowerCase());
        const matchesFacets = productFacets.every((facet) => {
          const selectedValue = productFilters[facet];
          if (!selectedValue) return true;
          const values = [product[facet], product[`available${facet[0].toUpperCase()}${facet.slice(1)}` as keyof CatalogueDesign]]
            .filter((value): value is string => typeof value === 'string' && !!value.trim());
          if (facet === 'size' || facet === 'surface' || facet === 'body') {
            values.push(...product.variants.map((variant) => variant[facet]));
          }
          return values.some((value) => value.toLowerCase() === selectedValue.toLowerCase());
        });
        return matchesSearch && matchesFacets;
      });
      return filtered.sort((a, b) =>
        sortOrder === 'az'
          ? a.name.localeCompare(b.name, undefined, { numeric: true })
          : b.name.localeCompare(a.name, undefined, { numeric: true }),
      );
    },
    [products, query, productFilters, sortOrder],
  );

  const facetOptions = useMemo(() => Object.fromEntries(productFacets.map((facet) => {
    const values = products.flatMap((product) => {
      const base = [product[facet], product[`available${facet[0].toUpperCase()}${facet.slice(1)}` as keyof CatalogueDesign]]
        .filter((value): value is string => typeof value === 'string' && !!value.trim());
      if (facet === 'size' || facet === 'surface' || facet === 'body') base.push(...product.variants.map((variant) => variant[facet]));
      return base;
    });
    return [facet, [...new Map(values.map((v) => [v.toLowerCase(), v])).values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))];
  })) as Record<ProductFacet, string[]>, [products]);

  const chosenProducts = products.filter((product) => selected.includes(product.id));
  // A public catalogue can be seen by anyone with the file, so designs marked Private stay out of it.
  const selectedProducts = publicCatalogue ? chosenProducts.filter((product) => !product.private) : chosenProducts;
  const hiddenPrivate = chosenProducts.length - selectedProducts.length;
  const activeStory = storyTemplates.find((template) => template.id === chosen.story);
  const activeStoryPages = activeStory?.pages ?? [];
  const isTileIndex = chosen.index === 'tile-index';
  const isFramedIndex = chosen.index === 'framed-index';
  const perIndexPage = isTileIndex ? tileIndexPageCapacity : isFramedIndex ? framedIndexPageCapacity : indexPageCapacity;
  const indexPageCount = includeIndex ? Math.ceil(selectedProducts.length / perIndexPage) : 0;
  const indexPages = Array.from({ length: indexPageCount }, (_, index) => ({
    page: index,
    products: selectedProducts.slice(index * perIndexPage, (index + 1) * perIndexPage),
  }));
  const toggle = (id: string) =>
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  const draftConfig = {
    name,
    remarks,
    selected,
    chosen,
    includeIndex,
    includeTechnical,
    includeContact,
    client,
    publicCatalogue,
    logo,
    dividers,
    unit,
    quality,
  };

  const save = () => {
    try {
      localStorage.setItem('tile-catalogue-builder-v1', JSON.stringify(draftConfig));
      setNotice('Catalogue draft saved on this device.');
    } catch {
      setNotice('Unable to save this draft in the browser.');
    }
  };

  const print = async () => {
    if (!selectedProducts.length) {
      setNotice('No designs are selected. Select at least one design in the Product list, then create the PDF.');
      return;
    }
    if (isCreating) return;
    setIsCreating(true);
    setNotice('Saving this PDF to Catalogue History…');
    let entry;
    try {
      entry = await catalogueService.createHistory({
        name: name.trim() || 'Untitled catalogue',
        assignedTo: selectedClient?.name ?? client,
        config: draftConfig,
      });
    } catch {
      setNotice('Could not save this PDF to Catalogue History. Check your connection and sign-in, then try again.');
      setIsCreating(false);
      return;
    }
    await catalogueService.updateHistoryStatus(entry.id, 'READY').catch(() => undefined);
    setIsCreating(false);
    setNotice('Catalogue saved to History. Review the preview, then choose Download PDF.');
    setViewerOnly(true);
    setPreview(true);
  };

  const downloadPdf = async () => {
    if (printPending) return;
    setPdfStatus('');
    try {
      const target = await chooseSaveTarget(pdfFileName(name || t('catalogueBuilder.untitledCatalogue')));
      if (!target) return;
      saveTarget.current = target;
      setPdfStatus(t('catalogueBuilder.pdfPreparing'));
      setPrintPending(true);
    } catch {
      setPdfStatus(t('catalogueBuilder.pdfFailed'));
    }
  };

  useEffect(() => {
    if (!preview || !printPending) return;
    let cancelled = false;
    const prepare = async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      try {
        await document.fonts.ready;
      } catch {
        // Printing can proceed with the browser fallback font.
      }
      const deadline = Date.now() + 45000;
      while (printRoot?.querySelectorAll('[data-print-image="pending"]').length && Date.now() < deadline) {
        await new Promise((resolve) => window.setTimeout(resolve, 100));
      }
      if (cancelled || !printRoot) return;

      const images = Array.from(printRoot.querySelectorAll<HTMLImageElement>('img'));
      await Promise.all(
        images.map(async (image) => {
          const imageDeadline = Date.now() + 45000;
          while ((!image.complete || image.naturalWidth === 0) && Date.now() < imageDeadline) {
            await new Promise((resolve) => window.setTimeout(resolve, 100));
          }
          try {
            await image.decode();
          } catch {
            // ProductImage renders its own fallback when an uploaded file is unavailable.
          }
        }),
      );
      if (!cancelled) {
        // Let the browser lay out the fully decoded pages before opening print preview.
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        if (cancelled) return;
        const target = saveTarget.current;
        const pages = Array.from(printRoot.querySelectorAll<HTMLElement>('[data-catalogue-page]'));
        try {
          if (!target || !pages.length) throw new Error('missing pages');
          const title = name.trim() || t('catalogueBuilder.untitledCatalogue');
          const pdf = await createCataloguePdf(pages, title, (done, total) => {
            if (!cancelled) setPdfStatus(t('catalogueBuilder.pdfProgress', { done, total }));
          });
          if (cancelled) return;
          setPdfStatus(t('catalogueBuilder.pdfSaving'));
          await target.write(pdf);
          if (!cancelled) setPdfStatus(t('catalogueBuilder.pdfSaved'));
        } catch {
          if (!cancelled) setPdfStatus(t('catalogueBuilder.pdfFailed'));
        } finally {
          saveTarget.current = null;
          if (!cancelled) setPrintPending(false);
        }
      }
    };
    void prepare();
    return () => {
      cancelled = true;
    };
  }, [preview, printPending, printRoot, name, t]);

  // Layout cards preview the real pages with this catalogue's designs, or the library's first designs when none are chosen yet.
  const sampleProducts = (selectedProducts.length ? selectedProducts : products).slice(0, indexPageCapacity);

  const renderTileIndexPage = (page: number, pageProducts: CatalogueDesign[], sample = false, layout: string = chosen.index) => {
            const collections = [...new Set(pageProducts.map((product) => product.collection.trim()).filter(Boolean))];
            const singleCollection = collections.length === 1 ? collections[0] : '';
            return (
              <section id={page === 0 && !sample ? 'catalogue-index' : undefined} className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.tileIndexPage}`} data-catalogue-page={sample ? undefined : ''} data-page-type={sample ? undefined : 'index'} data-index-layout={layout} key={`index-${page}`}>
                <div className={styles.tileIndexTitle}>
                  <strong>{singleCollection || name || t('catalogueBuilder.indexTitle')}</strong>
                  {singleCollection && <span>{t('catalogueBuilder.collectionLabel')}</span>}
                </div>
                <img className={styles.tileIndexLogo} src="/catalogue-themes/endless-2026/flais-wordmark.png" alt="Flais Granito — The Architectural Surfaces" />
                <div className={layout === 'framed-index' ? `${styles.tileIndexGrid} ${styles.sixAcross}` : styles.tileIndexGrid}>
                  {pageProducts.map((product) => {
                    const face = product.media.find((media) => media.role === 'tile-face');
                    return (
                      <a className={styles.tileIndexItem} href={`#catalogue-product-${product.id}`} key={product.id}>
                        <span className={styles.tileIndexSwatch}>
                          {face ? <ProductImage id={face.id} alt={product.name} /> : null}
                        </span>
                        <span className={styles.tileIndexName}>
                          {splitIndexName(product.name).map((line) => <span key={line}>{line}</span>)}
                        </span>
                      </a>
                    );
                  })}
                </div>
                <div className={styles.tileIndexTap}>
                  <Pointer className={styles.tileIndexTapIcon} strokeWidth={1.6} aria-hidden="true" />
                  <span>{t('catalogueBuilder.tapToExplore')}</span>
                </div>
                <p className={styles.tileIndexHelp}>{t('catalogueBuilder.indexHelp')}</p>
                <p className={styles.tileIndexWebsite}>{t('catalogueBuilder.website')}</p>
              </section>
            );
  };

  const renderDynamicIndexPage = (page: number, pageProducts: CatalogueDesign[], sample = false) => (
            <section id={page === 0 && !sample ? 'catalogue-index' : undefined} className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.dynamicIndexPage}`} data-catalogue-page={sample ? undefined : ''} data-page-type={sample ? undefined : 'index'} data-index-layout={chosen.index} key={`index-${page}`}>
              <header className={styles.dynamicIndexHeading}>
                <div>
                  <strong>{name || t('catalogueBuilder.indexTitle')}</strong>
                </div>
              </header>
              <div className={styles.dynamicIndexGrid} style={getIndexGridStyle(pageProducts.length)}>
                {pageProducts.map((product) => {
                  const face = product.media.find((media) => media.role === 'tile-face');
                  return (
                    <figure className={styles.dynamicIndexItem} key={product.id}>
                      <a className={styles.dynamicIndexLink} href={`#catalogue-product-${product.id}`}>
                        <div className={styles.dynamicIndexSwatch}>
                          {face ? <ProductImage id={face.id} alt={product.name} /> : <span>{product.name}</span>}
                        </div>
                        <figcaption>{product.name}</figcaption>
                      </a>
                    </figure>
                  );
                })}
              </div>
              <footer className={styles.dynamicIndexFooter}>{t('catalogueBuilder.indexFooter')}</footer>
            </section>
  );

  const renderProductPages = (product: CatalogueDesign, sample = false, layout: string = chosen.design) => {
            const tileFaces = product.media.filter((media) => media.role === 'tile-face');
            // The reference layout always shows two portrait face tiles. Use the real extra faces (2 and 3);
            // when a design has fewer, fill the empty slot with a different crop of face 1 (top-left / bottom-right),
            // so no tile is an exact copy of the main image.
            const randomSlots: { media: CatalogueMedia; crop?: 'a' | 'b' }[] = tileFaces[0] ? [
              tileFaces[1] ? { media: tileFaces[1] } : { media: tileFaces[0], crop: 'a' },
              tileFaces[2] ? { media: tileFaces[2] } : { media: tileFaces[0], crop: 'b' },
            ] : [];
            const roomImages = product.media.filter((media) => media.role === 'preview');
            const variant = product.variants?.[0];
            const collectionName = product.collection || product.availableCollection || '';
            const surfaceValue = product.surface || variant?.surface || product.availableSurface || '—';
            const sizeValue = product.size || variant?.size || product.availableSize || '—';
            const thickness = product.thickness || variant?.thickness || product.availableThickness;
            // Spec values in the catalogue style: "1200x1800MM" and "09 MM".
            const lengthUnit = asUnit(unit);
            const sizeSpec = sizeValue === '—' ? sizeValue : sizeInUnit(sizeValue, lengthUnit);
            const thicknessNumber = thickness?.replace(/\s*mm$/i, '').trim();
            const thicknessSpec = thicknessNumber ? thicknessInUnit(thicknessNumber, lengthUnit) : '—';
            const virtualUrl = product.url360?.trim() || '';
            const qrValue = virtualUrl || [
              `Product: ${product.name}`,
              `Collection: ${collectionName || '—'}`,
              `Surface: ${surfaceValue}`,
              `Size: ${sizeSpec}`,
              `Thickness: ${thicknessSpec}`,
            ].join('\n');
            if (layout === 'darkpanel-design') {
              // Dark two-panel layout: five tile faces on the left, the room photo in a rounded frame on the right.
              const faceSlots: { media: CatalogueMedia; crop?: string }[] = tileFaces[0] ? [
                { media: tileFaces[0] },
                ...(['a', 'b', 'c', 'd'] as const).map((crop, index) => (tileFaces[index + 1] ? { media: tileFaces[index + 1] } : { media: tileFaces[0], crop })),
              ] : [];
              const specs: [string, string][] = [
                [t('catalogue.fields.size'), sizeSpec],
                [t('catalogueBuilder.darkPanel.finish'), surfaceValue],
                [t('catalogueBuilder.thicknessSpecLabel'), thicknessSpec],
              ];
              return (
                <Fragment key={product.id}>
                  {!sample && roomImages.map((room) => (
                    <section className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.roomPage}`} data-catalogue-page data-page-type="room" key={room.id}>
                      <ProductImage id={room.id} alt={product.name} />
                      <footer className={styles.roomCaption}>
                        <strong>{product.name}</strong>
                      </footer>
                    </section>
                  ))}
                  <section id={sample ? undefined : `catalogue-product-${product.id}`} className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.productPage} ${styles.darkPanelPage}`} data-catalogue-page={sample ? undefined : ''} data-page-type={sample ? undefined : 'product'} data-design-layout="darkpanel-design">
                    <i className={styles.dpDivider} aria-hidden="true" />
                    <div className={styles.dpTiles}>
                      {faceSlots.length > 0 ? faceSlots.map((slot, index) => (
                        <figure key={`${slot.media.id}-${index}`} data-crop={slot.crop}>
                          <ProductImage id={slot.media.id} alt={`${product.name} ${index + 1}`} />
                        </figure>
                      )) : <div className={styles.missingTile}>{product.name}</div>}
                    </div>
                    <p className={styles.dpCollection}><strong>{collectionName || surfaceValue}</strong><span>{t('catalogueBuilder.collectionLabel')}</span></p>
                    <a className={styles.dpReturn} href="#catalogue-index" aria-label={t('catalogueBuilder.returnToIndex')}>
                      <Pointer strokeWidth={1.5} aria-hidden="true" />
                      <span><span>{t('catalogueBuilder.returnToLabel')}</span><strong>{t('catalogueBuilder.indexLabel')}</strong></span>
                    </a>
                    <h2 className={styles.dpName}>{product.name}</h2>
                    {tileFaces.length > 1 && (
                      <p className={styles.dpFaces}><i aria-hidden="true" /><span>{t('catalogueBuilder.randomFaceCount', { count: String(tileFaces.length).padStart(2, '0') })}</span></p>
                    )}
                    <dl className={styles.dpSpecs}>
                      {specs.map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className={styles.dpFrame} aria-hidden="true" />
                    {logo && <img className={styles.dpLogo} src="/catalogue-themes/dark-panel/flais-wordmark-white.png" alt="Flais Granito" />}
                    <div className={styles.dpRoom}>
                      {roomImages[0] ? <ProductImage id={roomImages[0].id} alt={product.name} /> : <div className={styles.missingTile}>{t('catalogueBuilder.fullBody.noRoom')}</div>}
                    </div>
                    {logo && <img className={styles.dpSeal} src="/catalogue-themes/dark-panel/flais-seal-white.png" alt="" />}
                    <p className={styles.dpDifferent}><span>{t('catalogueBuilder.darkPanel.its')}</span><strong>{t('catalogueBuilder.darkPanel.different')}</strong></p>
                    <p className={styles.dpWebsite}>{t('catalogueBuilder.website')}</p>
                  </section>
                </Fragment>
              );
            }
            if (layout === 'hanging-design') {
              // Hanging layout: one large tile and two more faces standing on a floor line, with the details beside them.
              const [width, height] = sizeValue.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
              // The tiles hang upright in their real proportion; 1:2 when the size is unknown.
              const ratio = width && height ? Math.min(width, height) / Math.max(width, height) : 0.5;
              const hangStyle = { '--ratio': ratio } as CSSProperties;
              const hungTiles = tileFaces[0] ? [{ media: tileFaces[0], crop: undefined }, ...randomSlots] : [];
              const specs: [string, string][] = [
                [t('catalogueBuilder.hanging.designName'), product.name],
                [t('catalogueBuilder.hanging.body'), product.body || '—'],
                [t('catalogueBuilder.hanging.finish'), surfaceValue],
                [t('catalogueBuilder.hanging.thickness'), thicknessSpec.replace(/\s+/g, '')],
              ];
              return (
                <Fragment key={product.id}>
                  {!sample && roomImages.map((room) => (
                    <section className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.roomPage}`} data-catalogue-page data-page-type="room" key={room.id}>
                      <ProductImage id={room.id} alt={product.name} />
                      <footer className={styles.roomCaption}>
                        <strong>{product.name}</strong>
                      </footer>
                    </section>
                  ))}
                  <section id={sample ? undefined : `catalogue-product-${product.id}`} className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.productPage} ${styles.hangingPage}`} data-catalogue-page={sample ? undefined : ''} data-page-type={sample ? undefined : 'product'} data-design-layout="hanging-design" style={hangStyle}>
                    <i className={styles.hangFloor} aria-hidden="true" />
                    {hungTiles.length > 0 ? hungTiles.map((slot, index) => (
                      <div className={styles.hangTile} key={`${slot.media.id}-${index}`}>
                        <i aria-hidden="true" /><i aria-hidden="true" />
                        <figure data-crop={slot.crop}>
                          <ProductImage id={slot.media.id} alt={`${product.name} ${index + 1}`} />
                        </figure>
                      </div>
                    )) : <div className={styles.hangTile}><div className={styles.missingTile}>{product.name}</div></div>}
                    <dl className={styles.hangSpecs}>
                      {specs.map(([label, value]) => (
                        <div key={label}>
                          <dt>{label} :</dt>
                          <dd>{value.toUpperCase()}</dd>
                        </div>
                      ))}
                    </dl>
                    {logo && (
                      <a className={styles.hangLogo} href="#catalogue-index" aria-label={t('catalogueBuilder.returnToIndex')}>
                        <img src="/catalogue-themes/hanging/flais-logo.png" alt="Flais Granito" />
                      </a>
                    )}
                    {sizeValue !== '—' && (
                      <div className={styles.hangStamp}>
                        <img src="/catalogue-themes/hanging/stamp-ring.png" alt="" />
                        {/* "1200X" on one line, "2400MM" under it, as in the reference stamp. */}
                        <p>{sizeSpec.toUpperCase().split(/(?<=X)/).map((line) => <span key={line}>{line.trim()}</span>)}</p>
                      </div>
                    )}
                  </section>
                </Fragment>
              );
            }
            if (layout === 'fullbody-design') {
              // Full body layout: the tile on the left, the room photo on the right, the details underneath.
              const unique = (values: string[]) => [...new Set(values.map((value) => value.trim()).filter(Boolean))];
              const sizes = unique([product.size, ...(product.variants ?? []).map((item) => item.size)]).map((value) => sizeInUnit(value, lengthUnit).toUpperCase());
              const finishes = unique([product.surface, ...(product.variants ?? []).map((item) => item.surface)]).map((value) => value.toUpperCase());
              const thicknesses = unique([product.thickness, ...(product.variants ?? []).map((item) => item.thickness)])
                .map((value) => thicknessInUnit(value, lengthUnit).replace(/\s+/g, ''))
                .filter((value) => value !== '—');
              const specs: [string, string][] = [
                [t('catalogueBuilder.fullBody.designName'), product.name.toUpperCase()],
                [t('catalogueBuilder.fullBody.availableSize'), sizes.join(' / ') || '—'],
                [t('catalogueBuilder.fullBody.availableFinish'), finishes.join(' / ') || '—'],
                [t('catalogueBuilder.fullBody.availableThickness'), thicknesses.join(' / ') || '—'],
              ];
              return (
                <Fragment key={product.id}>
                  <section id={sample ? undefined : `catalogue-product-${product.id}`} className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.productPage} ${styles.fullBodyPage}`} data-catalogue-page={sample ? undefined : ''} data-page-type={sample ? undefined : 'product'} data-design-layout="fullbody-design">
                    <p className={styles.fullBodyBadge}>{t('catalogueBuilder.fullBody.full')} <span>{t('catalogueBuilder.fullBody.body')}</span></p>
                    {logo && <img className={styles.fullBodySeal} src="/catalogue-themes/flais-book/flais-seal.png" alt="Flais Granito" />}
                    <div className={styles.fullBodyTile}>
                      {tileFaces[0] ? <ProductImage id={tileFaces[0].id} alt={product.name} /> : <div className={styles.missingTile}>{product.name}</div>}
                    </div>
                    <div className={styles.fullBodyRoom}>
                      {roomImages[0] ? <ProductImage id={roomImages[0].id} alt={product.name} /> : <div className={styles.missingTile}>{t('catalogueBuilder.fullBody.noRoom')}</div>}
                    </div>
                    <dl className={styles.fullBodySpecs} data-dense={specs.some(([, value]) => value.length > 32) ? '' : undefined}>
                      {specs.map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className={styles.fullBodyQr}>
                      <span>
                        <Pointer strokeWidth={1.5} aria-hidden="true" />
                        <b>{t('catalogueBuilder.fullBody.scanLine1')}<br />{t('catalogueBuilder.fullBody.scanLine2')}</b>
                      </span>
                      <QRCodeSVG value={qrValue} size={144} level="M" marginSize={0} title={virtualUrl ? t('catalogueBuilder.scanVirtual') : t('catalogueBuilder.scanDetails')} />
                    </div>
                    <a className={styles.fullBodyRange} href="#catalogue-index" aria-label={t('catalogueBuilder.returnToIndex')}>
                      <ChevronLeft strokeWidth={1.8} aria-hidden="true" />
                      <span><strong>{t('catalogueBuilder.fullBody.product')}</strong>{t('catalogueBuilder.fullBody.range')}</span>
                    </a>
                  </section>
                  {!sample && roomImages.slice(1).map((room) => (
                    <section className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.roomPage}`} data-catalogue-page data-page-type="room" key={room.id}>
                      <ProductImage id={room.id} alt={product.name} />
                      <footer className={styles.roomCaption}>
                        <strong>{product.name}</strong>
                      </footer>
                    </section>
                  ))}
                </Fragment>
              );
            }
            return (
              <Fragment key={product.id}>
                {!sample && roomImages.map((room) => (
                  <section className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.roomPage}`} data-catalogue-page data-page-type="room" key={room.id}>
                    <ProductImage id={room.id} alt={product.name} />
                    <footer className={styles.roomCaption}>
                      <strong>{product.name}</strong>
                    </footer>
                  </section>
                ))}
                <section id={sample ? undefined : `catalogue-product-${product.id}`} className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.productPage}`} data-catalogue-page={sample ? undefined : ''} data-page-type={sample ? undefined : 'product'} data-design-layout={chosen.design}>
                  <div className={styles.tileHero}>
                    {tileFaces[0] ? <ProductImage id={tileFaces[0].id} alt={product.name} /> : <div className={styles.missingTile}>{product.name}</div>}
                    {logo && <img className={styles.flaisSeal} src="/catalogue-themes/flais-book/flais-seal.png" alt="Flais Granito" />}
                  </div>
                  <div className={styles.productDetails}>
                    <a className={styles.returnToIndex} href="#catalogue-index" aria-label={t('catalogueBuilder.returnToIndex')}>
                      <Pointer className={styles.returnToIndexIcon} strokeWidth={1.5} aria-hidden="true" />
                      <span className={styles.returnToIndexText}>
                        <span>{t('catalogueBuilder.returnToLabel')}</span>
                        <strong>{t('catalogueBuilder.indexLabel')}</strong>
                      </span>
                    </a>
                    <div className={styles.collectionMark}>
                      <strong>{collectionName || surfaceValue}</strong>
                      <span>{t('catalogueBuilder.collectionLabel')}</span>
                    </div>
                    {randomSlots.length > 0 && (
                      <div className={styles.randomGrid}>
                        {randomSlots.map((slot, index) => (
                          <figure key={`${slot.media.id}-${index}`} data-crop={slot.crop}>
                            <ProductImage id={slot.media.id} alt={`${product.name} ${t('catalogue.fields.faces')} ${index + 2}`} />
                          </figure>
                        ))}
                      </div>
                    )}
                    <div className={styles.productIdentity}>
                      <h2>{product.name}</h2>
                      {(product.alternateName || product.extraName) && <p>{product.alternateName || product.extraName}</p>}
                    </div>
                    {randomSlots.length > 0 && (
                      <div className={styles.randomFaceLegend}>
                        <span>{t('catalogueBuilder.randomFaceCount', { count: String(tileFaces.length).padStart(2, '0') })}</span>
                        <div className={styles.randomFaceSwatches} aria-hidden="true"><i /><i /><i /></div>
                      </div>
                    )}
                    <div className={styles.qrCallout}>
                      <QRCodeSVG
                        value={qrValue}
                        size={144}
                        level="M"
                        marginSize={0}
                        title={virtualUrl ? t('catalogueBuilder.scanVirtual') : t('catalogueBuilder.scanDetails')}
                      />
                      <span>{virtualUrl ? t('catalogueBuilder.scanVirtual') : t('catalogueBuilder.scanDetails')}</span>
                    </div>
                    <dl className={styles.productSpecs}>
                      {[
                        // Values are cased here, not with CSS, so the size keeps its lowercase "x" (1200x1800MM).
                        [t('catalogue.fields.surface'), surfaceValue.toUpperCase()],
                        [t('catalogue.fields.size'), sizeSpec],
                        [t('catalogueBuilder.thicknessSpecLabel'), thicknessSpec],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </section>
              </Fragment>
            );
  };

  const renderLayoutCard = (section: Section, layout: string) => {
    const isStory = section === 'story';
    const isIndex = section === 'index';
    const isDesign = section === 'design';
    const template = isStory ? storyTemplates.find((item) => item.id === layout) : undefined;
    const indexTemplate = isIndex ? indexTemplates.find((item) => item.id === layout) : undefined;
    const designTemplate = isDesign ? designTemplates.find((item) => item.id === layout) : undefined;
    const isContact = section === 'contact';
    const active = isStory
      ? chosen.story === layout
      : isIndex
        ? includeIndex && chosen.index === layout
        : section === 'technical'
          ? includeTechnical
          : isContact
            ? includeContact
            : chosen[section] === layout;
    const label = template
      ? t(`catalogueBuilder.${template.label}`)
      : isIndex
        ? t(`catalogueBuilder.${indexTemplate?.label ?? 'selectedDesignIndexName'}`)
        : isContact
          ? t('catalogueBuilder.contactTemplateName')
          : isDesign
            ? t(`catalogueBuilder.${designTemplate?.label}`)
            : t('catalogueBuilder.technicalTemplateName');
    const count = template?.count ?? (isIndex ? indexPageCount : isDesign ? selectedProducts.length : isContact ? 1 : technicalPages.length);
    const image = template?.src ?? (isContact ? '/catalogue-themes/endless-2026/flais-wordmark.png' : isIndex ? '/catalogue-themes/endless-2026/index-preview.jpg' : technicalPages[0]);
    return (
      <button
        type="button"
        className={`${styles.layoutCard} ${(isIndex || isDesign) && sampleProducts.length ? styles.wide : ''} ${active ? styles.active : ''}`}
        key={layout}
        aria-pressed={active}
        onClick={() => {
          if (isStory) setChosen((current) => ({ ...current, story: current.story === layout ? '' : layout }));
          else if (isIndex) {
            if (includeIndex && chosen.index === layout) setIncludeIndex(false);
            else {
              setChosen((current) => ({ ...current, index: layout }));
              setIncludeIndex(true);
            }
          } else if (section === 'technical') setIncludeTechnical((current) => !current);
          else if (isContact) setIncludeContact((current) => !current);
          else if (isDesign) setChosen((current) => ({ ...current, design: layout }));
        }}
      >
        {(isIndex || isDesign) && sampleProducts.length ? (
          <LayoutThumb>
            {isDesign
              ? renderProductPages(sampleProducts[0], true, layout)
              : layout === 'tile-index'
                ? renderTileIndexPage(0, sampleProducts.slice(0, tileIndexPageCapacity), true)
                : layout === 'framed-index'
                  ? renderTileIndexPage(0, sampleProducts.slice(0, framedIndexPageCapacity), true, 'framed-index')
                  : renderDynamicIndexPage(0, sampleProducts, true)}
          </LayoutThumb>
        ) : isIndex ? (
          <div className={`${styles.indexTemplateThumb} ${styles.templateThumb} ${layout === 'tile-index' ? styles.tileIndexThumb : ''}`} aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        ) : isDesign ? (
          <div className={styles.designTemplateThumb} aria-hidden="true">
            <i /><i /><i /><i />
          </div>
        ) : (
          <img
            className={`${styles.templateThumb} ${isStory ? `${styles.storyThumb} ${template?.portraitFirst === false ? styles.storyThumbWide : ''}` : section === 'technical' ? styles.technicalThumb : styles.indexThumb}`}
            src={image}
            alt={label}
          />
        )}
        <span className={styles.layoutCaption}>
          {label}
          <span>{t('catalogueBuilder.pageCount', { count })}</span>
        </span>
      </button>
    );
  };

  return (
    <main className={styles.builder}>
      <header className={styles.top}>
        <div>
          <span className={styles.kicker}>CATALOGUE STUDIO</span>
          <h1>Catalogue Builder</h1>
        </div>
        <div className={styles.toolbar}>
          {guideHidden && (
            <button type="button" onClick={() => setGuide(false)}>
              <CircleHelp size={17} />
              <span>{t('catalogueBuilder.guide.show')}</span>
            </button>
          )}
          <button aria-label={t('catalogueBuilder.preview')} onClick={() => setPreview((value) => !value)}>
            <Eye size={17} />
            <span>{t('catalogueBuilder.preview')}</span>
          </button>
          <button onClick={save}>
            <Save size={17} />
            <span>{t('catalogueBuilder.saveDraft')}</span>
          </button>
          <button className={styles.primary} onClick={print} disabled={isCreating}>
            <Printer size={17} />
            <span>{isCreating ? t('catalogueBuilder.preparingPdf') : t('catalogueBuilder.createPdf')}</span>
          </button>
        </div>
      </header>
      {notice && (
        <div className={styles.notice} role="status">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      {!guideHidden && !viewerOnly && (
        <BuilderGuide named={!!name.trim()} designCount={selectedProducts.length} previewed={hasPreviewed} onClose={() => setGuide(true)} />
      )}
      <section className={styles.settings}>
        <div className={styles.catalogueName}>
          <label>
            <span>{t('catalogueBuilder.catalogueName')}</span>
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t('catalogueBuilder.catalogueNamePlaceholder')} />
          </label>
          <label>
            <span>{t('catalogueBuilder.remarks')}</span>
            <input value={remarks} onChange={(event) => setRemarks(event.target.value)} placeholder={t('catalogueBuilder.remarksPlaceholder')} />
          </label>
        </div>
        <label className={styles.toggle}>
          <input type="checkbox" checked={publicCatalogue} onChange={(event) => setPublicCatalogue(event.target.checked)} />
          {t('catalogueBuilder.public')}
        </label>
        <label className={styles.client}>
          {t('catalogueBuilder.client')}
          <select value={client} onChange={(event) => setClient(event.target.value)}>
            <option value="">{t('catalogueBuilder.selectClient')}</option>
            <option value={t('catalogueBuilder.generalCatalogue')}>{t('catalogueBuilder.generalCatalogue')}</option>
            {clients.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className={styles.toggle}>
          <input type="checkbox" checked={logo} onChange={(event) => setLogo(event.target.checked)} />
          {t('catalogueBuilder.logo')}
        </label>
        <label className={styles.toggle}>
          <input type="checkbox" checked={dividers} onChange={(event) => setDividers(event.target.checked)} />
          {t('catalogueBuilder.divider')}
        </label>
        <label>
          {t('catalogueBuilder.units')}
          <select value={unit} onChange={(event) => setUnit(event.target.value)}>
            <option>mm</option>
            <option>cm</option>
            <option>in</option>
          </select>
        </label>
        {publicCatalogue && <span className={styles.qualityHint} role="status">{hiddenPrivate ? t('catalogueBuilder.publicHidden', { count: hiddenPrivate }) : t('catalogueBuilder.publicHint')}</span>}
        <span className={styles.qualityLabel}><Printer size={15} />{t('catalogueBuilder.printQuality')}</span>
      </section>
      <div className={`${styles.workarea} ${preview ? styles.previewMode : ''}`}>
        <section className={styles.layouts} aria-label="Page layouts">
          {(Object.keys(layouts) as Section[])
            .filter((section) => section !== 'divider' || dividers)
            .map((section) => (
              <section className={styles.layoutSection} key={section}>
                <header>
                  <h2>{t(`catalogueBuilder.${sectionKeys[section]}`)}</h2>
                  {section === 'index' ? (
                    <span className={styles.pendingBadge}>{t('catalogueBuilder.indexTemplateCount', { count: indexPageCount })}</span>
                  ) : section === 'technical' || section === 'contact' ? (
                    <span className={styles.pendingBadge}>
                      {(section === 'technical' ? includeTechnical : includeContact)
                        ? t('catalogueBuilder.pageCount', { count: section === 'technical' ? technicalPages.length : 1 })
                        : t('catalogueBuilder.excluded')}
                    </span>
                  ) : section === 'design' ? (
                    <span className={styles.pendingBadge}>{t('catalogueBuilder.pageCount', { count: selectedProducts.length })}</span>
                  ) : layouts[section].length ? (
                    <span className={styles.pendingBadge}>
                      {t('catalogueBuilder.storyTemplateReady', {
                        count: storyTemplates.find((template) => template.id === chosen.story)?.count ?? 0,
                      })}
                    </span>
                  ) : (
                    <span className={styles.pendingBadge}>{t('catalogueBuilder.awaitingArtwork')}</span>
                  )}
                </header>
                {layouts[section].length ? (
                  <div className={styles.layoutCards}>
                    {layouts[section].map((layout) => renderLayoutCard(section, layout))}
                  </div>
                ) : (
                  <div className={styles.templatePending}>
                    <LayoutTemplate size={18} />
                    <span>
                      {section === 'divider'
                        ? t('catalogueBuilder.templatePending', { section: t(`catalogueBuilder.${sectionKeys[section]}`).toLowerCase() })
                        : t('catalogueBuilder.templatePending', { section: t(`catalogueBuilder.${sectionKeys[section]}`).toLowerCase() })}
                    </span>
                  </div>
                )}
              </section>
            ))}
        </section>
        <aside className={styles.products}>
          <div className={styles.productTools}>
            <label className={styles.search}>
              <Search size={16} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search designs" aria-label="Search designs" />
            </label>
            <span>{selectedProducts.length} selected</span>
          </div>
          <div className={styles.filters}>
            {productFacets.map((facet) => (
              <label key={facet}>
                <span>{t(`catalogue.fields.${facet}`)}</span>
                <select
                  value={productFilters[facet]}
                  onChange={(event) => setProductFilters((current) => ({ ...current, [facet]: event.target.value }))}
                  aria-label={t(`catalogue.fields.${facet}`)}
                >
                  <option value="">{t(`catalogueBuilder.${allFacetLabels[facet]}`)}</option>
                  {facetOptions[facet].map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
            ))}
            <label>
              <span>{t('catalogueBuilder.sortProducts')}</span>
              <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as 'az' | 'za')} aria-label={t('catalogueBuilder.sortProducts')}>
                <option value="az">{t('catalogueBuilder.sortAz')}</option>
                <option value="za">{t('catalogueBuilder.sortZa')}</option>
              </select>
            </label>
          </div>
          <div className={styles.productList}>
            {loading ? (
              <p>Loading designs…</p>
            ) : (
              visible.map((product) => {
                const photo = product.media.find((media) => media.role === 'preview') || product.media.find((media) => media.role === 'tile-face');
                return (
                  <label className={styles.product} key={product.id}>
                    <input type="checkbox" checked={selected.includes(product.id)} onChange={() => toggle(product.id)} />
                    <span className={styles.productPhoto}>
                      {photo ? <ProductImage id={photo.id} alt={product.name} /> : <LayoutTemplate size={20} />}
                    </span>
                    <span className={styles.productInfo}>
                      <strong>{product.name}</strong>
                      <span>{product.size} · {product.collection} · {product.surface} · {product.thickness} mm</span>
                    </span>
                    <button
                      type="button"
                      className={styles.iconButton}
                      aria-label={`Remove ${product.name}`}
                      onClick={(event) => {
                        event.preventDefault();
                        toggle(product.id);
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </label>
                );
              })
            )}
            {!loading && !visible.length && <p className={styles.empty}>No designs match your search.</p>}
          </div>
          <footer>
            <span>{selectedProducts.length} designs in catalogue</span>
            <button onClick={() => setSelected((current) => Array.from(new Set([...current, ...visible.map((product) => product.id)])))}>
              <Plus size={15} />Add visible
            </button>
          </footer>
        </aside>
      </div>
      {preview && printRoot && createPortal(
        <section className={`${styles.previewSheet} ${viewerOnly ? styles.viewerOnly : ''}`} data-print-sheet data-viewer-only={viewerOnly ? '' : undefined} data-quality={quality.toLowerCase()}>
          <header className={styles.previewToolbar} data-print-toolbar aria-label={t('catalogueBuilder.previewControls')}>
            <div className={styles.previewToolbarActions}>
              {pdfStatus && <span className={styles.previewPrintHint} role="status">{pdfStatus}</span>}
              <button className={styles.previewDownload} onClick={() => void downloadPdf()} disabled={printPending || loading} aria-label={t('catalogueBuilder.downloadPdf')} title={t('catalogueBuilder.downloadPdf')}>
                <ArrowDownToLine size={18} />
              </button>
              <button onClick={() => {
                if (viewerOnly) router.push('/catalogues/history');
                else setPreview(false);
              }} aria-label={t('catalogueBuilder.closePreview')} title={t('catalogueBuilder.closePreview')}><X size={18} /></button>
            </div>
          </header>
          {remarks && <p className={styles.previewRemark} data-print-remark>{remarks}</p>}
          {activeStoryPages.map((src, index) => (
            <section
              className={`${styles.cataloguePage} ${index === 0 && activeStory?.portraitFirst ? styles.portraitPage : styles.landscapePage}`}
              data-catalogue-page
              key={src}
              aria-label={t('catalogueBuilder.storyPageNumber', { number: index + 1 })}
            >
              <img className={styles.fullPageArtwork} src={src} alt={t('catalogueBuilder.storyPageNumber', { number: index + 1 })} />
              {index === 0 && activeStory?.clientLogoOnCover && coverLogoId && <ClientLogo id={'lightCover' in activeStory && activeStory.lightCover ? selectedClient?.logoId || coverLogoId : coverLogoId} alt={selectedClient?.name ?? ''} className={styles.clientCoverLogo} />}
            </section>
          ))}
          {(isTileIndex || isFramedIndex) && indexPages.map(({ page, products: pageProducts }) => renderTileIndexPage(page, pageProducts))}
          {!isTileIndex && !isFramedIndex && indexPages.map(({ page, products: pageProducts }) => renderDynamicIndexPage(page, pageProducts))}
          {selectedProducts.map((product) => renderProductPages(product))}
          {includeTechnical && technicalPages.map((src, index) => (
            <section className={`${styles.cataloguePage} ${styles.landscapePage} ${styles.technicalPage}`} data-catalogue-page key={src}>
              <img className={styles.fullPageArtwork} src={src} alt={t('catalogueBuilder.technicalPageNumber', { number: index + 1 })} />
            </section>
          ))}
          {includeContact && (
            <section className={`${styles.cataloguePage} ${styles.portraitPage} ${styles.closingPage}`} data-catalogue-page aria-label={t('catalogueBuilder.contactSection')}>
              <div className={styles.closingFooter}>
                <div className={styles.closingContact}>
                  {selectedClient?.logoId || selectedClient?.whiteLogoId ? (
                    <ClientLogo id={selectedClient.logoId || selectedClient.whiteLogoId} alt={selectedClient.name} className={styles.clientContactLogo} />
                  ) : (
                    <img src="/catalogue-themes/endless-2026/flais-wordmark.png" alt="Flais Granito — The Architectural Surfaces" />
                  )}
                  {selectedClient && (
                    <div className={styles.clientContactDetails}>
                      <strong>{selectedClient.name}</strong>
                      {selectedClient.address && <p>{selectedClient.address}</p>}
                      {[selectedClient.city, selectedClient.state, selectedClient.country].filter(Boolean).length > 0 && <p>{[selectedClient.city, selectedClient.state, selectedClient.country].filter(Boolean).join(', ')}</p>}
                      {(selectedClient.phone || selectedClient.email || selectedClient.website) && <p>{[selectedClient.phone && `${selectedClient.phoneCode} ${selectedClient.phone}`, selectedClient.email, selectedClient.website].filter(Boolean).join('  |  ')}</p>}
                    </div>
                  )}
                  <strong>Mfg By Keval Granito LLP</strong>
                  <p>Mfg By Keval Granito LLP</p>
                  <p>Survey No. 151/p1, Unchi Mandal, Halvad Highway,<br />Morbi, Gujarat 363642.</p>
                  <p className={styles.closingLinks}>info@flaisgranito.com <span>|</span> www.flaisgranito.com</p>
                </div>
                <div className={styles.closingSlogan} aria-label="It's different">
                  <img src="/catalogue-themes/endless-2026/its-different-gradient.png" alt="It's different" />
                </div>
              </div>
            </section>
          )}
        </section>,
        printRoot,
      )}
    </main>
  );
}

function ProductImage({ id, alt }: { id: string; alt: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    catalogueService.url(id).then((value) => {
      if (alive) setUrl(value);
    }).catch(() => {
      if (alive) setUrl('unavailable');
    });
    return () => {
      alive = false;
    };
  }, [id]);
  if (url === 'unavailable') return <span className={styles.photoUnavailable} data-print-image="failed">{alt}</span>;
  return url ? <img src={url} alt={alt} data-print-image="ready" /> : <span className={styles.photoLoading} data-print-image="pending" />;
}
