import getTemplate from "../helpers/getHandlebarTemplate.js";
// import * as L from 'leaflet/dist/leaflet-src.js'; // safari bug exists in this version https://github.com/Leaflet/Leaflet/issues/7255
import * as L from '../vendor/leaflet-src.js'; // wait for the bug fix to get into a released version to remove this local JS file and import from the leaflet package

export default (function(window, document, $) {

    // Initialize the map
    function initMaps(el, i) {
        // Timestamp for testing purposes
        console.log(new Date().toLocaleTimeString())

        const mapWrapper = el;

        if (mapWrapper.hasAttribute('data-leaflet-init')) {
            // already initialized for this element
            return;
        }
        mapWrapper.setAttribute('data-leaflet-init', '1');

        const compiledTemplate = getTemplate('mapMarkerInfo');

        // Get the maps data (this could be replaced with an api)
        const { map, markers, isStatic = 0, hideAttribution = 0 } = ma.leafletMapData[i]; // Data object created in @molecules/leaflet-map.twig

        // max bounds
            // Function to get the bounds of the tiles
            // Disable the minZoon and the maxBounds to get an accurate bounds
            // window.getMapBounds = function() {
            //     console.log(mymap.getBounds());
            // };
        // const corner1 = L.latLng(43.12916191721289, -67.40279674530031); //northEast
        // const corner2 = L.latLng(41.09188542307055, -76.28524303436281); //southWest
        // const maxBounds = L.latLngBounds(corner1, corner2);

        const mymap = L
            .map(mapWrapper, {
                center: [map.center.lat, map.center.lng],
                zoom: map.zoom || 0,
                zoomControl: false,
                minZoom: 7,
                scrollWheelZoom: false,
                dragging: false
                // maxBounds is disabled due to unexpected shifting when popups are hitting the boundaries.
                // This can be turned back on when the tiles are large enough so that the min zoom level shows the whole state and have enough tiles padded for popups.
                // maxBounds,
            });

        mymap.attributionControl.setPrefix(false);

        // Observe and react to container resizing
        const resizeObserver = new ResizeObserver(() => {
            mymap.invalidateSize();
        });
        resizeObserver.observe(mapWrapper);

        // if map is not static, add zoom control with custom position
        if (!isStatic) {
            L.control.zoom({
                    position: 'bottomleft'
                })
                .addTo(mymap);
        }

        // add tile layer image to map
        L
            .tileLayer('https://tiles.arcgis.com/tiles/hGdibHYSPO59RG1h/arcgis/rest/services/MassGISBasemap/MapServer/tile/{z}/{y}/{x}', {
                attribution: 'Source: <a href ="https://www.mass.gov/service-details/about-massgis">MassGIS</a>'
            })
            .addTo(mymap);

        if (hideAttribution) {
            mapWrapper.querySelector('.leaflet-control-attribution').style.display = 'none';
        }

        // Accessibility: ensure the Leaflet popup close button is announced as "Close".
        // Leaflet renders the close button as an "×" without an accessible name, so screen readers
        // may read "times". Add aria-label on popup open.
        mymap.on('popupopen', function (e) {
          const btn = e && e.popup && e.popup._closeButton;
          if (btn) {
            btn.setAttribute('aria-label', 'Close');
          }
        });

        // use marker count to determine if map bounds should be set
        const markerArray = markers.map((marker) => [marker.position.lat, marker.position.lng]);

        const shouldFitBounds = !map.zoom || map.zoom === 0;

        function setMapBounds() {
          if (markerArray.length) {
            mymap.fitBounds(markerArray, {
              padding: [60, 60]
            });
          }
        }

        if (shouldFitBounds) {
          const observer = new ResizeObserver(() => {
            if (mapWrapper.offsetWidth > 0 && mapWrapper.offsetHeight > 0) {
              setMapBounds();
              observer.disconnect();
            }
          });
          observer.observe(mapWrapper);
        }

        // custom marker icon
        var markerIcon = L.icon({
            iconUrl: `${ma.imagePath}/marker-map.svg`,

            iconSize: [50, 50],
            iconAnchor: [25, 50],
            /* The coordinates of the "tip" of the icon (relative to its top left corner). The icon will be aligned so that this point is at the marker's geographical location. Centered by default if size is specified, also can be set in CSS with negative margins.
              see leaflet docs: https://leafletjs.com/reference-1.7.1.html#icon-iconanchor
            */
            popupAnchor: [0, -50],
            shadowUrl: ''
        });

        window.leafletMarkers = [];
        window.leafletMap = mymap;

        $('.ma__leaflet-map').on('keydown', function(e) {

            const { key } = e;

            if (key == 'Escape' && $('.leaflet-popup-content-wrapper').length == 0) {
                e.preventDefault();
                const $a = $('.ma__location-listing__map > a');
                if ($a) {
                    $a.trigger('click');
                }
            }
        });

        // add markers to map
        markers.forEach(({ position, infoWindow }) => {

            let infoData = infoTransform(infoWindow);


            const mymarker = L.marker(
                    L.latLng(+position.lat, +position.lng), {
                        icon: markerIcon,
                        interactive: !isStatic,
                        alt: position.alt
                    })
                .addTo(mymap)
                .bindPopup(compiledTemplate(infoData));

            $(mymarker._icon).attr('role', 'button');
            if (isStatic) {
              $(mymarker._icon).attr('tabindex', '-1');
              $(mymarker._icon).attr('aria-hidden', 'true');
            }

            $(mymarker._icon).on('keydown', function(e) {
                const { key } = e;

                if (key == 'Tab') {
                    mymarker.closePopup();
                    return;
                }

                if (key == 'Escape') {
                    e.preventDefault();
                    if ($('.leaflet-popup-content-wrapper').length == 0) {
                        const $a = $('.ma__location-listing__map > a');
                        if ($a) {
                            $a.trigger('click');
                        }
                    } else {
                        mymarker.closePopup();
                    }
                    return;
                }

                e.preventDefault();

                switch (key) {
                    case ' ':
                    case 'Spacebar': // IE
                    case 'Enter':
                        mymarker.openPopup();
                        $('.leaflet-popup-content-wrapper').attr('tabindex', 1);
                        $('.leaflet-popup-content-wrapper').focus();

                        $('.leaflet-popup-content-wrapper').on('keydown', function(e) {
                            const { key } = e;
                            if (key == 'Escape') {
                                mymarker.closePopup();
                                $(mymarker._icon).focus();
                            }

                            if (key == 'Tab') {
                                if ($(this).is(e.target)) {
                                    e.preventDefault()
                                    if (e.shiftKey) {
                                        $(mymarker._icon).focus();
                                    } else {
                                        $('.leaflet-popup-content-wrapper a').first().focus();
                                    }
                                }
                            }
                        });

                        $('.leaflet-popup-content-wrapper a').first().on('keydown', function(e) {
                            const { key } = e;
                            if (key == 'Tab' && e.shiftKey) {
                                e.preventDefault();
                                $('.leaflet-popup-content-wrapper').focus();
                            }
                        });

                        $('.leaflet-popup-close-button').on('keydown', function(e) {
                            const { key } = e;
                            if (key == ' ' || key == 'Spacebar' || key == 'Enter') {
                                e.preventDefault()
                                mymarker.closePopup();
                                $(mymarker._icon).focus();
                            }

                            if (key == 'Tab') {
                                e.preventDefault();
                                $(mymarker._icon).focus();
                            }
                        });

                        break;
                }
            });

            window.leafletMarkers.push(mymarker);
        })

        // disable map interactions if is static
        if (isStatic) {
            mymap.touchZoom.disable();
            mymap.doubleClickZoom.disable();
            mymap.boxZoom.disable();
            mymap.keyboard.disable();
            if (mymap.tap) mymap.tap.disable();
            mapWrapper.style.cursor = 'default';
        } else {
            let locked = true;
            const containerID = `map${i}_lockStatus`;
            const setStatusText = (status) => status ? 'Click or tap INSIDE map to move the map' : 'Click or tap OUTSIDE map to scroll the page';
            const customControl = L.Control.extend({
                options: {
                    position: 'topleft'
                },
                onAdd: function(map) {
                    var container = L.DomUtil.create('div', 'leaflet-control-attribution');
                    container.id = containerID;
                    container.style.backgroundColor = 'rgba(255, 255, 255, 0.7)';
                    container.style.padding = '3px';
                    container.innerHTML = setStatusText(locked)

                    return container;
                }
            });

            mymap.addControl(new customControl());

            const container = L.DomUtil.get(containerID);

            const unlockMove = () => {
                locked = false;
                container.innerHTML = setStatusText(locked);
                //mymap.scrollWheelZoom.enable();
                mymap.dragging.enable();
            }

            const lockMove = () => {
                    locked = true;
                    container.innerHTML = setStatusText(locked);
                    mymap.scrollWheelZoom.disable();
                    mymap.dragging.disable();
                }
                /* Prevent scolling/swiping ambiguity
                 ** Only enable scroll zoom and pane if map is in focus, and disable after user click outside of the map */
            mymap.on('focus', unlockMove);

            // Markers and popup are not recognized as part of the map object on events, hence needs custom events to simulate onblur on the map and its children elements.
            const customBlur = (target) => {
                const inMap = mapWrapper.contains(target)
                if (!inMap) {
                    lockMove();
                }
            }

            document.onclick = (e) => {
                const { target } = e;
                customBlur(target)
            };

            document.onkeyup = (e) => {
                if (e.key == 'Tab') {
                    const target = document.activeElement;
                    customBlur(target)
                }
            }
        }
    }

    /**
     * Return formatted marker infowindow data.
     *
     * @param data
     *   Infowindow data object:
     *   "infoWindow": {
     *      "name": "Attleboro District Court",
     *      "phone": "15082225900",
     *      "fax": "15082233706",
     *      "email": "courts@state.ma.us",
     *      "address": "88 North Main Street\nAttleboro, MA 02703"
     *   }
     *
     * @returns {*}
     *   Object with passed data and new infoData property.
     */
    function infoTransform(data) {
        let infoData = {
            phoneFormatted: formatPhone(data.phone),
            faxFormatted: formatPhone(data.fax)
        };
        return Object.assign({}, data, infoData);
    }

    /**
     * Return phone number data formatted for map marker.
     *
     * @param phone
     *   "15082225900",
     * @returns {string}
     *    (508) 222-5900
     */
    function formatPhone(phone) {
        let phoneTemp = phone && phone[0] === '1' ? phone.substring(1) : phone;
        return phoneTemp ? phoneTemp.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3') : null;
    }

    function initAllInContext(ctx) {
        const uninitialized = ctx.querySelectorAll('.js-leaflet-map:not([data-leaflet-init])');
        if (!uninitialized.length) return;
        // Compute stable index based on order in the full document to match ma.leafletMapData[i]
        const all = document.querySelectorAll('.js-leaflet-map');
        uninitialized.forEach((el) => {
            const idx = Array.prototype.indexOf.call(all, el);
            initMaps(el, idx);
        });
    }

    document.addEventListener('DOMContentLoaded', function() {
        initAllInContext(document);
    });

    $(document).on('ajaxComplete', function () {
        initAllInContext(document);
    });

})(window, document, jQuery);
