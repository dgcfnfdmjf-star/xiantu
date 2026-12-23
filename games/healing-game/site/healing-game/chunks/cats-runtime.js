
( function () {

	class GLTFLoader extends THREE.Loader {

		constructor( manager ) {

			super( manager );
			this.dracoLoader = null;
			this.ktx2Loader = null;
			this.meshoptDecoder = null;
			this.pluginCallbacks = [];
			this.register( function ( parser ) {

				return new GLTFMaterialsClearcoatExtension( parser );

			} );
			this.register( function ( parser ) {

				return new GLTFTextureBasisUExtension( parser );

			} );
			this.register( function ( parser ) {

				return new GLTFTextureWebPExtension( parser );

			} );
			this.register( function ( parser ) {

				return new GLTFMaterialsTransmissionExtension( parser );

			} );
			this.register( function ( parser ) {

				return new GLTFLightsExtension( parser );

			} );
			this.register( function ( parser ) {

				return new GLTFMeshoptCompression( parser );

			} );

		}

		load( url, onLoad, onProgress, onError ) {

			const scope = this;
			let resourcePath;

			if ( this.resourcePath !== '' ) {

				resourcePath = this.resourcePath;

			} else if ( this.path !== '' ) {

				resourcePath = this.path;

			} else {

				resourcePath = THREE.LoaderUtils.extractUrlBase( url );

			} // Tells the LoadingManager to track an extra item, which resolves after
			// the model is fully loaded. This means the count of items loaded will
			// be incorrect, but ensures manager.onLoad() does not fire early.


			this.manager.itemStart( url );

			const _onError = function ( e ) {

				if ( onError ) {

					onError( e );

				} else {

					console.error( e );

				}

				scope.manager.itemError( url );
				scope.manager.itemEnd( url );

			};

			const loader = new THREE.FileLoader( this.manager );
			loader.setPath( this.path );
			loader.setResponseType( 'arraybuffer' );
			loader.setRequestHeader( this.requestHeader );
			loader.setWithCredentials( this.withCredentials );
			loader.load( url, function ( data ) {

				try {

					scope.parse( data, resourcePath, function ( gltf ) {

						onLoad( gltf );
						scope.manager.itemEnd( url );

					}, _onError );

				} catch ( e ) {

					_onError( e );

				}

			}, onProgress, _onError );

		}

		setDRACOLoader( dracoLoader ) {

			this.dracoLoader = dracoLoader;
			return this;

		}

		setDDSLoader() {

			throw new Error( 'THREE.GLTFLoader: "MSFT_texture_dds" no longer supported. Please update to "KHR_texture_basisu".' );

		}

		setKTX2Loader( ktx2Loader ) {

			this.ktx2Loader = ktx2Loader;
			return this;

		}

		setMeshoptDecoder( meshoptDecoder ) {

			this.meshoptDecoder = meshoptDecoder;
			return this;

		}

		register( callback ) {

			if ( this.pluginCallbacks.indexOf( callback ) === - 1 ) {

				this.pluginCallbacks.push( callback );

			}

			return this;

		}

		unregister( callback ) {

			if ( this.pluginCallbacks.indexOf( callback ) !== - 1 ) {

				this.pluginCallbacks.splice( this.pluginCallbacks.indexOf( callback ), 1 );

			}

			return this;

		}

		parse( data, path, onLoad, onError ) {

			let content;
			const extensions = {};
			const plugins = {};

			if ( typeof data === 'string' ) {

				content = data;

			} else {

				const magic = THREE.LoaderUtils.decodeText( new Uint8Array( data, 0, 4 ) );

				if ( magic === BINARY_EXTENSION_HEADER_MAGIC ) {

					try {

						extensions[ EXTENSIONS.KHR_BINARY_GLTF ] = new GLTFBinaryExtension( data );

					} catch ( error ) {

						if ( onError ) onError( error );
						return;

					}

					content = extensions[ EXTENSIONS.KHR_BINARY_GLTF ].content;

				} else {

					content = THREE.LoaderUtils.decodeText( new Uint8Array( data ) );

				}

			}

			const json = JSON.parse( content );

			if ( json.asset === undefined || json.asset.version[ 0 ] < 2 ) {

				if ( onError ) onError( new Error( 'THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported.' ) );
				return;

			}

			const parser = new GLTFParser( json, {
				path: path || this.resourcePath || '',
				crossOrigin: this.crossOrigin,
				requestHeader: this.requestHeader,
				manager: this.manager,
				ktx2Loader: this.ktx2Loader,
				meshoptDecoder: this.meshoptDecoder
			} );
			parser.fileLoader.setRequestHeader( this.requestHeader );

			for ( let i = 0; i < this.pluginCallbacks.length; i ++ ) {

				const plugin = this.pluginCallbacks[ i ]( parser );
				plugins[ plugin.name ] = plugin; // Workaround to avoid determining as unknown extension
				// in addUnknownExtensionsToUserData().
				// Remove this workaround if we move all the existing
				// extension handlers to plugin system

				extensions[ plugin.name ] = true;

			}

			if ( json.extensionsUsed ) {

				for ( let i = 0; i < json.extensionsUsed.length; ++ i ) {

					const extensionName = json.extensionsUsed[ i ];
					const extensionsRequired = json.extensionsRequired || [];

					switch ( extensionName ) {

						case EXTENSIONS.KHR_MATERIALS_UNLIT:
							extensions[ extensionName ] = new GLTFMaterialsUnlitExtension();
							break;

						case EXTENSIONS.KHR_MATERIALS_PBR_SPECULAR_GLOSSINESS:
							extensions[ extensionName ] = new GLTFMaterialsPbrSpecularGlossinessExtension();
							break;

						case EXTENSIONS.KHR_DRACO_MESH_COMPRESSION:
							extensions[ extensionName ] = new GLTFDracoMeshCompressionExtension( json, this.dracoLoader );
							break;

						case EXTENSIONS.KHR_TEXTURE_TRANSFORM:
							extensions[ extensionName ] = new GLTFTextureTransformExtension();
							break;

						case EXTENSIONS.KHR_MESH_QUANTIZATION:
							extensions[ extensionName ] = new GLTFMeshQuantizationExtension();
							break;

						default:
							if ( extensionsRequired.indexOf( extensionName ) >= 0 && plugins[ extensionName ] === undefined ) {

								console.warn( 'THREE.GLTFLoader: Unknown extension "' + extensionName + '".' );

							}

					}

				}

			}

			parser.setExtensions( extensions );
			parser.setPlugins( plugins );
			parser.parse( onLoad, onError );

		}

	}
	/* GLTFREGISTRY */


	function GLTFRegistry() {

		let objects = {};
		return {
			get: function ( key ) {

				return objects[ key ];

			},
			add: function ( key, object ) {

				objects[ key ] = object;

			},
			remove: function ( key ) {

				delete objects[ key ];

			},
			removeAll: function () {

				objects = {};

			}
		};

	}
	/*********************************/

	/********** EXTENSIONS ***********/

	/*********************************/


	const EXTENSIONS = {
		KHR_BINARY_GLTF: 'KHR_binary_glTF',
		KHR_DRACO_MESH_COMPRESSION: 'KHR_draco_mesh_compression',
		KHR_LIGHTS_PUNCTUAL: 'KHR_lights_punctual',
		KHR_MATERIALS_CLEARCOAT: 'KHR_materials_clearcoat',
		KHR_MATERIALS_PBR_SPECULAR_GLOSSINESS: 'KHR_materials_pbrSpecularGlossiness',
		KHR_MATERIALS_TRANSMISSION: 'KHR_materials_transmission',
		KHR_MATERIALS_UNLIT: 'KHR_materials_unlit',
		KHR_TEXTURE_BASISU: 'KHR_texture_basisu',
		KHR_TEXTURE_TRANSFORM: 'KHR_texture_transform',
		KHR_MESH_QUANTIZATION: 'KHR_mesh_quantization',
		EXT_TEXTURE_WEBP: 'EXT_texture_webp',
		EXT_MESHOPT_COMPRESSION: 'EXT_meshopt_compression'
	};
	/**
	 * Punctual Lights Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_lights_punctual
	 */

	class GLTFLightsExtension {

		constructor( parser ) {

			this.parser = parser;
			this.name = EXTENSIONS.KHR_LIGHTS_PUNCTUAL; // THREE.Object3D instance caches

			this.cache = {
				refs: {},
				uses: {}
			};

		}

		_markDefs() {

			const parser = this.parser;
			const nodeDefs = this.parser.json.nodes || [];

			for ( let nodeIndex = 0, nodeLength = nodeDefs.length; nodeIndex < nodeLength; nodeIndex ++ ) {

				const nodeDef = nodeDefs[ nodeIndex ];

				if ( nodeDef.extensions && nodeDef.extensions[ this.name ] && nodeDef.extensions[ this.name ].light !== undefined ) {

					parser._addNodeRef( this.cache, nodeDef.extensions[ this.name ].light );

				}

			}

		}

		_loadLight( lightIndex ) {

			const parser = this.parser;
			const cacheKey = 'light:' + lightIndex;
			let dependency = parser.cache.get( cacheKey );
			if ( dependency ) return dependency;
			const json = parser.json;
			const extensions = json.extensions && json.extensions[ this.name ] || {};
			const lightDefs = extensions.lights || [];
			const lightDef = lightDefs[ lightIndex ];
			let lightNode;
			const color = new THREE.Color( 0xffffff );
			if ( lightDef.color !== undefined ) color.fromArray( lightDef.color );
			const range = lightDef.range !== undefined ? lightDef.range : 0;

			switch ( lightDef.type ) {

				case 'directional':
					lightNode = new THREE.DirectionalLight( color );
					lightNode.target.position.set( 0, 0, - 1 );
					lightNode.add( lightNode.target );
					break;

				case 'point':
					lightNode = new THREE.PointLight( color );
					lightNode.distance = range;
					break;

				case 'spot':
					lightNode = new THREE.SpotLight( color );
					lightNode.distance = range; // Handle spotlight properties.

					lightDef.spot = lightDef.spot || {};
					lightDef.spot.innerConeAngle = lightDef.spot.innerConeAngle !== undefined ? lightDef.spot.innerConeAngle : 0;
					lightDef.spot.outerConeAngle = lightDef.spot.outerConeAngle !== undefined ? lightDef.spot.outerConeAngle : Math.PI / 4.0;
					lightNode.angle = lightDef.spot.outerConeAngle;
					lightNode.penumbra = 1.0 - lightDef.spot.innerConeAngle / lightDef.spot.outerConeAngle;
					lightNode.target.position.set( 0, 0, - 1 );
					lightNode.add( lightNode.target );
					break;

				default:
					throw new Error( 'THREE.GLTFLoader: Unexpected light type: ' + lightDef.type );

			} // Some lights (e.g. spot) default to a position other than the origin. Reset the position
			// here, because node-level parsing will only override position if explicitly specified.


			lightNode.position.set( 0, 0, 0 );
			lightNode.decay = 2;
			if ( lightDef.intensity !== undefined ) lightNode.intensity = lightDef.intensity;
			lightNode.name = parser.createUniqueName( lightDef.name || 'light_' + lightIndex );
			dependency = Promise.resolve( lightNode );
			parser.cache.add( cacheKey, dependency );
			return dependency;

		}

		createNodeAttachment( nodeIndex ) {

			const self = this;
			const parser = this.parser;
			const json = parser.json;
			const nodeDef = json.nodes[ nodeIndex ];
			const lightDef = nodeDef.extensions && nodeDef.extensions[ this.name ] || {};
			const lightIndex = lightDef.light;
			if ( lightIndex === undefined ) return null;
			return this._loadLight( lightIndex ).then( function ( light ) {

				return parser._getNodeRef( self.cache, lightIndex, light );

			} );

		}

	}
	/**
	 * Unlit Materials Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_unlit
	 */


	class GLTFMaterialsUnlitExtension {

		constructor() {

			this.name = EXTENSIONS.KHR_MATERIALS_UNLIT;

		}

		getMaterialType() {

			return THREE.MeshBasicMaterial;

		}

		extendParams( materialParams, materialDef, parser ) {

			const pending = [];
			materialParams.color = new THREE.Color( 1.0, 1.0, 1.0 );
			materialParams.opacity = 1.0;
			const metallicRoughness = materialDef.pbrMetallicRoughness;

			if ( metallicRoughness ) {

				if ( Array.isArray( metallicRoughness.baseColorFactor ) ) {

					const array = metallicRoughness.baseColorFactor;
					materialParams.color.fromArray( array );
					materialParams.opacity = array[ 3 ];

				}

				if ( metallicRoughness.baseColorTexture !== undefined ) {

					pending.push( parser.assignTexture( materialParams, 'map', metallicRoughness.baseColorTexture ) );

				}

			}

			return Promise.all( pending );

		}

	}
	/**
	 * Clearcoat Materials Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_clearcoat
	 */


	class GLTFMaterialsClearcoatExtension {

		constructor( parser ) {

			this.parser = parser;
			this.name = EXTENSIONS.KHR_MATERIALS_CLEARCOAT;

		}

		getMaterialType( materialIndex ) {

			const parser = this.parser;
			const materialDef = parser.json.materials[ materialIndex ];
			if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;
			return THREE.MeshPhysicalMaterial;

		}

		extendMaterialParams( materialIndex, materialParams ) {

			const parser = this.parser;
			const materialDef = parser.json.materials[ materialIndex ];

			if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

				return Promise.resolve();

			}

			const pending = [];
			const extension = materialDef.extensions[ this.name ];

			if ( extension.clearcoatFactor !== undefined ) {

				materialParams.clearcoat = extension.clearcoatFactor;

			}

			if ( extension.clearcoatTexture !== undefined ) {

				pending.push( parser.assignTexture( materialParams, 'clearcoatMap', extension.clearcoatTexture ) );

			}

			if ( extension.clearcoatRoughnessFactor !== undefined ) {

				materialParams.clearcoatRoughness = extension.clearcoatRoughnessFactor;

			}

			if ( extension.clearcoatRoughnessTexture !== undefined ) {

				pending.push( parser.assignTexture( materialParams, 'clearcoatRoughnessMap', extension.clearcoatRoughnessTexture ) );

			}

			if ( extension.clearcoatNormalTexture !== undefined ) {

				pending.push( parser.assignTexture( materialParams, 'clearcoatNormalMap', extension.clearcoatNormalTexture ) );

				if ( extension.clearcoatNormalTexture.scale !== undefined ) {

					const scale = extension.clearcoatNormalTexture.scale; // https://github.com/mrdoob/three.js/issues/11438#issuecomment-507003995

					materialParams.clearcoatNormalScale = new THREE.Vector2( scale, - scale );

				}

			}

			return Promise.all( pending );

		}

	}
	/**
	 * Transmission Materials Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_transmission
	 * Draft: https://github.com/KhronosGroup/glTF/pull/1698
	 */


	class GLTFMaterialsTransmissionExtension {

		constructor( parser ) {

			this.parser = parser;
			this.name = EXTENSIONS.KHR_MATERIALS_TRANSMISSION;

		}

		getMaterialType( materialIndex ) {

			const parser = this.parser;
			const materialDef = parser.json.materials[ materialIndex ];
			if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) return null;
			return THREE.MeshPhysicalMaterial;

		}

		extendMaterialParams( materialIndex, materialParams ) {

			const parser = this.parser;
			const materialDef = parser.json.materials[ materialIndex ];

			if ( ! materialDef.extensions || ! materialDef.extensions[ this.name ] ) {

				return Promise.resolve();

			}

			const pending = [];
			const extension = materialDef.extensions[ this.name ];

			if ( extension.transmissionFactor !== undefined ) {

				materialParams.transmission = extension.transmissionFactor;

			}

			if ( extension.transmissionTexture !== undefined ) {

				pending.push( parser.assignTexture( materialParams, 'transmissionMap', extension.transmissionTexture ) );

			}

			return Promise.all( pending );

		}

	}
	/**
	 * BasisU Texture Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_texture_basisu
	 */


	class GLTFTextureBasisUExtension {

		constructor( parser ) {

			this.parser = parser;
			this.name = EXTENSIONS.KHR_TEXTURE_BASISU;

		}

		loadTexture( textureIndex ) {

			const parser = this.parser;
			const json = parser.json;
			const textureDef = json.textures[ textureIndex ];

			if ( ! textureDef.extensions || ! textureDef.extensions[ this.name ] ) {

				return null;

			}

			const extension = textureDef.extensions[ this.name ];
			const source = json.images[ extension.source ];
			const loader = parser.options.ktx2Loader;

			if ( ! loader ) {

				if ( json.extensionsRequired && json.extensionsRequired.indexOf( this.name ) >= 0 ) {

					throw new Error( 'THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures' );

				} else {

					// Assumes that the extension is optional and that a fallback texture is present
					return null;

				}

			}

			return parser.loadTextureImage( textureIndex, source, loader );

		}

	}
	/**
	 * WebP Texture Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Vendor/EXT_texture_webp
	 */


	class GLTFTextureWebPExtension {

		constructor( parser ) {

			this.parser = parser;
			this.name = EXTENSIONS.EXT_TEXTURE_WEBP;
			this.isSupported = null;

		}

		loadTexture( textureIndex ) {

			const name = this.name;
			const parser = this.parser;
			const json = parser.json;
			const textureDef = json.textures[ textureIndex ];

			if ( ! textureDef.extensions || ! textureDef.extensions[ name ] ) {

				return null;

			}

			const extension = textureDef.extensions[ name ];
			const source = json.images[ extension.source ];
			let loader = parser.textureLoader;

			if ( source.uri ) {

				const handler = parser.options.manager.getHandler( source.uri );
				if ( handler !== null ) loader = handler;

			}

			return this.detectSupport().then( function ( isSupported ) {

				if ( isSupported ) return parser.loadTextureImage( textureIndex, source, loader );

				if ( json.extensionsRequired && json.extensionsRequired.indexOf( name ) >= 0 ) {

					throw new Error( 'THREE.GLTFLoader: WebP required by asset but unsupported.' );

				} // Fall back to PNG or JPEG.


				return parser.loadTexture( textureIndex );

			} );

		}

		detectSupport() {

			if ( ! this.isSupported ) {

				this.isSupported = new Promise( function ( resolve ) {

					const image = new Image(); // Lossy test image. Support for lossy images doesn't guarantee support for all
					// WebP images, unfortunately.

					image.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';

					image.onload = image.onerror = function () {

						resolve( image.height === 1 );

					};

				} );

			}

			return this.isSupported;

		}

	}
	/**
	* meshopt BufferView Compression Extension
	*
	* Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Vendor/EXT_meshopt_compression
	*/


	class GLTFMeshoptCompression {

		constructor( parser ) {

			this.name = EXTENSIONS.EXT_MESHOPT_COMPRESSION;
			this.parser = parser;

		}

		loadBufferView( index ) {

			const json = this.parser.json;
			const bufferView = json.bufferViews[ index ];

			if ( bufferView.extensions && bufferView.extensions[ this.name ] ) {

				const extensionDef = bufferView.extensions[ this.name ];
				const buffer = this.parser.getDependency( 'buffer', extensionDef.buffer );
				const decoder = this.parser.options.meshoptDecoder;

				if ( ! decoder || ! decoder.supported ) {

					if ( json.extensionsRequired && json.extensionsRequired.indexOf( this.name ) >= 0 ) {

						throw new Error( 'THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files' );

					} else {

						// Assumes that the extension is optional and that fallback buffer data is present
						return null;

					}

				}

				return Promise.all( [ buffer, decoder.ready ] ).then( function ( res ) {

					const byteOffset = extensionDef.byteOffset || 0;
					const byteLength = extensionDef.byteLength || 0;
					const count = extensionDef.count;
					const stride = extensionDef.byteStride;
					const result = new ArrayBuffer( count * stride );
					const source = new Uint8Array( res[ 0 ], byteOffset, byteLength );
					decoder.decodeGltfBuffer( new Uint8Array( result ), count, stride, source, extensionDef.mode, extensionDef.filter );
					return result;

				} );

			} else {

				return null;

			}

		}

	}
	/* BINARY EXTENSION */


	const BINARY_EXTENSION_HEADER_MAGIC = 'glTF';
	const BINARY_EXTENSION_HEADER_LENGTH = 12;
	const BINARY_EXTENSION_CHUNK_TYPES = {
		JSON: 0x4E4F534A,
		BIN: 0x004E4942
	};

	class GLTFBinaryExtension {

		constructor( data ) {

			this.name = EXTENSIONS.KHR_BINARY_GLTF;
			this.content = null;
			this.body = null;
			const headerView = new DataView( data, 0, BINARY_EXTENSION_HEADER_LENGTH );
			this.header = {
				magic: THREE.LoaderUtils.decodeText( new Uint8Array( data.slice( 0, 4 ) ) ),
				version: headerView.getUint32( 4, true ),
				length: headerView.getUint32( 8, true )
			};

			if ( this.header.magic !== BINARY_EXTENSION_HEADER_MAGIC ) {

				throw new Error( 'THREE.GLTFLoader: Unsupported glTF-Binary header.' );

			} else if ( this.header.version < 2.0 ) {

				throw new Error( 'THREE.GLTFLoader: Legacy binary file detected.' );

			}

			const chunkContentsLength = this.header.length - BINARY_EXTENSION_HEADER_LENGTH;
			const chunkView = new DataView( data, BINARY_EXTENSION_HEADER_LENGTH );
			let chunkIndex = 0;

			while ( chunkIndex < chunkContentsLength ) {

				const chunkLength = chunkView.getUint32( chunkIndex, true );
				chunkIndex += 4;
				const chunkType = chunkView.getUint32( chunkIndex, true );
				chunkIndex += 4;

				if ( chunkType === BINARY_EXTENSION_CHUNK_TYPES.JSON ) {

					const contentArray = new Uint8Array( data, BINARY_EXTENSION_HEADER_LENGTH + chunkIndex, chunkLength );
					this.content = THREE.LoaderUtils.decodeText( contentArray );

				} else if ( chunkType === BINARY_EXTENSION_CHUNK_TYPES.BIN ) {

					const byteOffset = BINARY_EXTENSION_HEADER_LENGTH + chunkIndex;
					this.body = data.slice( byteOffset, byteOffset + chunkLength );

				} // Clients must ignore chunks with unknown types.


				chunkIndex += chunkLength;

			}

			if ( this.content === null ) {

				throw new Error( 'THREE.GLTFLoader: JSON content not found.' );

			}

		}

	}
	/**
	 * DRACO THREE.Mesh Compression Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_draco_mesh_compression
	 */


	class GLTFDracoMeshCompressionExtension {

		constructor( json, dracoLoader ) {

			if ( ! dracoLoader ) {

				throw new Error( 'THREE.GLTFLoader: No DRACOLoader instance provided.' );

			}

			this.name = EXTENSIONS.KHR_DRACO_MESH_COMPRESSION;
			this.json = json;
			this.dracoLoader = dracoLoader;
			this.dracoLoader.preload();

		}

		decodePrimitive( primitive, parser ) {

			const json = this.json;
			const dracoLoader = this.dracoLoader;
			const bufferViewIndex = primitive.extensions[ this.name ].bufferView;
			const gltfAttributeMap = primitive.extensions[ this.name ].attributes;
			const threeAttributeMap = {};
			const attributeNormalizedMap = {};
			const attributeTypeMap = {};

			for ( const attributeName in gltfAttributeMap ) {

				const threeAttributeName = ATTRIBUTES[ attributeName ] || attributeName.toLowerCase();
				threeAttributeMap[ threeAttributeName ] = gltfAttributeMap[ attributeName ];

			}

			for ( const attributeName in primitive.attributes ) {

				const threeAttributeName = ATTRIBUTES[ attributeName ] || attributeName.toLowerCase();

				if ( gltfAttributeMap[ attributeName ] !== undefined ) {

					const accessorDef = json.accessors[ primitive.attributes[ attributeName ] ];
					const componentType = WEBGL_COMPONENT_TYPES[ accessorDef.componentType ];
					attributeTypeMap[ threeAttributeName ] = componentType;
					attributeNormalizedMap[ threeAttributeName ] = accessorDef.normalized === true;

				}

			}

			return parser.getDependency( 'bufferView', bufferViewIndex ).then( function ( bufferView ) {

				return new Promise( function ( resolve ) {

					dracoLoader.decodeDracoFile( bufferView, function ( geometry ) {

						for ( const attributeName in geometry.attributes ) {

							const attribute = geometry.attributes[ attributeName ];
							const normalized = attributeNormalizedMap[ attributeName ];
							if ( normalized !== undefined ) attribute.normalized = normalized;

						}

						resolve( geometry );

					}, threeAttributeMap, attributeTypeMap );

				} );

			} );

		}

	}
	/**
	 * Texture Transform Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_texture_transform
	 */


	class GLTFTextureTransformExtension {

		constructor() {

			this.name = EXTENSIONS.KHR_TEXTURE_TRANSFORM;

		}

		extendTexture( texture, transform ) {

			texture = texture.clone();

			if ( transform.offset !== undefined ) {

				texture.offset.fromArray( transform.offset );

			}

			if ( transform.rotation !== undefined ) {

				texture.rotation = transform.rotation;

			}

			if ( transform.scale !== undefined ) {

				texture.repeat.fromArray( transform.scale );

			}

			if ( transform.texCoord !== undefined ) {

				console.warn( 'THREE.GLTFLoader: Custom UV sets in "' + this.name + '" extension not yet supported.' );

			}

			texture.needsUpdate = true;
			return texture;

		}

	}
	/**
	 * Specular-Glossiness Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_materials_pbrSpecularGlossiness
	 */

	/**
	 * A sub class of StandardMaterial with some of the functionality
	 * changed via the `onBeforeCompile` callback
	 * @pailhead
	 */


	class GLTFMeshStandardSGMaterial extends THREE.MeshStandardMaterial {

		constructor( params ) {

			super();
			this.isGLTFSpecularGlossinessMaterial = true; //various chunks that need replacing

			const specularMapParsFragmentChunk = [ '#ifdef USE_SPECULARMAP', '	uniform sampler2D specularMap;', '#endif' ].join( '\n' );
			const glossinessMapParsFragmentChunk = [ '#ifdef USE_GLOSSINESSMAP', '	uniform sampler2D glossinessMap;', '#endif' ].join( '\n' );
			const specularMapFragmentChunk = [ 'vec3 specularFactor = specular;', '#ifdef USE_SPECULARMAP', '	vec4 texelSpecular = texture2D( specularMap, vUv );', '	texelSpecular = sRGBToLinear( texelSpecular );', '	// reads channel RGB, compatible with a glTF Specular-Glossiness (RGBA) texture', '	specularFactor *= texelSpecular.rgb;', '#endif' ].join( '\n' );
			const glossinessMapFragmentChunk = [ 'float glossinessFactor = glossiness;', '#ifdef USE_GLOSSINESSMAP', '	vec4 texelGlossiness = texture2D( glossinessMap, vUv );', '	// reads channel A, compatible with a glTF Specular-Glossiness (RGBA) texture', '	glossinessFactor *= texelGlossiness.a;', '#endif' ].join( '\n' );
			const lightPhysicalFragmentChunk = [ 'PhysicalMaterial material;', 'material.diffuseColor = diffuseColor.rgb * ( 1. - max( specularFactor.r, max( specularFactor.g, specularFactor.b ) ) );', 'vec3 dxy = max( abs( dFdx( geometryNormal ) ), abs( dFdy( geometryNormal ) ) );', 'float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );', 'material.specularRoughness = max( 1.0 - glossinessFactor, 0.0525 ); // 0.0525 corresponds to the base mip of a 256 cubemap.', 'material.specularRoughness += geometryRoughness;', 'material.specularRoughness = min( material.specularRoughness, 1.0 );', 'material.specularColor = specularFactor;' ].join( '\n' );
			const uniforms = {
				specular: {
					value: new THREE.Color().setHex( 0xffffff )
				},
				glossiness: {
					value: 1
				},
				specularMap: {
					value: null
				},
				glossinessMap: {
					value: null
				}
			};
			this._extraUniforms = uniforms;

			this.onBeforeCompile = function ( shader ) {

				for ( const uniformName in uniforms ) {

					shader.uniforms[ uniformName ] = uniforms[ uniformName ];

				}

				shader.fragmentShader = shader.fragmentShader.replace( 'uniform float roughness;', 'uniform vec3 specular;' ).replace( 'uniform float metalness;', 'uniform float glossiness;' ).replace( '#include <roughnessmap_pars_fragment>', specularMapParsFragmentChunk ).replace( '#include <metalnessmap_pars_fragment>', glossinessMapParsFragmentChunk ).replace( '#include <roughnessmap_fragment>', specularMapFragmentChunk ).replace( '#include <metalnessmap_fragment>', glossinessMapFragmentChunk ).replace( '#include <lights_physical_fragment>', lightPhysicalFragmentChunk );

			};

			Object.defineProperties( this, {
				specular: {
					get: function () {

						return uniforms.specular.value;

					},
					set: function ( v ) {

						uniforms.specular.value = v;

					}
				},
				specularMap: {
					get: function () {

						return uniforms.specularMap.value;

					},
					set: function ( v ) {

						uniforms.specularMap.value = v;

						if ( v ) {

							this.defines.USE_SPECULARMAP = ''; // USE_UV is set by the renderer for specular maps

						} else {

							delete this.defines.USE_SPECULARMAP;

						}

					}
				},
				glossiness: {
					get: function () {

						return uniforms.glossiness.value;

					},
					set: function ( v ) {

						uniforms.glossiness.value = v;

					}
				},
				glossinessMap: {
					get: function () {

						return uniforms.glossinessMap.value;

					},
					set: function ( v ) {

						uniforms.glossinessMap.value = v;

						if ( v ) {

							this.defines.USE_GLOSSINESSMAP = '';
							this.defines.USE_UV = '';

						} else {

							delete this.defines.USE_GLOSSINESSMAP;
							delete this.defines.USE_UV;

						}

					}
				}
			} );
			delete this.metalness;
			delete this.roughness;
			delete this.metalnessMap;
			delete this.roughnessMap;
			this.setValues( params );

		}

		copy( source ) {

			super.copy( source );
			this.specularMap = source.specularMap;
			this.specular.copy( source.specular );
			this.glossinessMap = source.glossinessMap;
			this.glossiness = source.glossiness;
			delete this.metalness;
			delete this.roughness;
			delete this.metalnessMap;
			delete this.roughnessMap;
			return this;

		}

	}

	class GLTFMaterialsPbrSpecularGlossinessExtension {

		constructor() {

			this.name = EXTENSIONS.KHR_MATERIALS_PBR_SPECULAR_GLOSSINESS;
			this.specularGlossinessParams = [ 'color', 'map', 'lightMap', 'lightMapIntensity', 'aoMap', 'aoMapIntensity', 'emissive', 'emissiveIntensity', 'emissiveMap', 'bumpMap', 'bumpScale', 'normalMap', 'normalMapType', 'displacementMap', 'displacementScale', 'displacementBias', 'specularMap', 'specular', 'glossinessMap', 'glossiness', 'alphaMap', 'envMap', 'envMapIntensity', 'refractionRatio' ];

		}

		getMaterialType() {

			return GLTFMeshStandardSGMaterial;

		}

		extendParams( materialParams, materialDef, parser ) {

			const pbrSpecularGlossiness = materialDef.extensions[ this.name ];
			materialParams.color = new THREE.Color( 1.0, 1.0, 1.0 );
			materialParams.opacity = 1.0;
			const pending = [];

			if ( Array.isArray( pbrSpecularGlossiness.diffuseFactor ) ) {

				const array = pbrSpecularGlossiness.diffuseFactor;
				materialParams.color.fromArray( array );
				materialParams.opacity = array[ 3 ];

			}

			if ( pbrSpecularGlossiness.diffuseTexture !== undefined ) {

				pending.push( parser.assignTexture( materialParams, 'map', pbrSpecularGlossiness.diffuseTexture ) );

			}

			materialParams.emissive = new THREE.Color( 0.0, 0.0, 0.0 );
			materialParams.glossiness = pbrSpecularGlossiness.glossinessFactor !== undefined ? pbrSpecularGlossiness.glossinessFactor : 1.0;
			materialParams.specular = new THREE.Color( 1.0, 1.0, 1.0 );

			if ( Array.isArray( pbrSpecularGlossiness.specularFactor ) ) {

				materialParams.specular.fromArray( pbrSpecularGlossiness.specularFactor );

			}

			if ( pbrSpecularGlossiness.specularGlossinessTexture !== undefined ) {

				const specGlossMapDef = pbrSpecularGlossiness.specularGlossinessTexture;
				pending.push( parser.assignTexture( materialParams, 'glossinessMap', specGlossMapDef ) );
				pending.push( parser.assignTexture( materialParams, 'specularMap', specGlossMapDef ) );

			}

			return Promise.all( pending );

		}

		createMaterial( materialParams ) {

			const material = new GLTFMeshStandardSGMaterial( materialParams );
			material.fog = true;
			material.color = materialParams.color;
			material.map = materialParams.map === undefined ? null : materialParams.map;
			material.lightMap = null;
			material.lightMapIntensity = 1.0;
			material.aoMap = materialParams.aoMap === undefined ? null : materialParams.aoMap;
			material.aoMapIntensity = 1.0;
			material.emissive = materialParams.emissive;
			material.emissiveIntensity = 1.0;
			material.emissiveMap = materialParams.emissiveMap === undefined ? null : materialParams.emissiveMap;
			material.bumpMap = materialParams.bumpMap === undefined ? null : materialParams.bumpMap;
			material.bumpScale = 1;
			material.normalMap = materialParams.normalMap === undefined ? null : materialParams.normalMap;
			material.normalMapType = THREE.TangentSpaceNormalMap;
			if ( materialParams.normalScale ) material.normalScale = materialParams.normalScale;
			material.displacementMap = null;
			material.displacementScale = 1;
			material.displacementBias = 0;
			material.specularMap = materialParams.specularMap === undefined ? null : materialParams.specularMap;
			material.specular = materialParams.specular;
			material.glossinessMap = materialParams.glossinessMap === undefined ? null : materialParams.glossinessMap;
			material.glossiness = materialParams.glossiness;
			material.alphaMap = null;
			material.envMap = materialParams.envMap === undefined ? null : materialParams.envMap;
			material.envMapIntensity = 1.0;
			material.refractionRatio = 0.98;
			return material;

		}

	}
	/**
	 * THREE.Mesh Quantization Extension
	 *
	 * Specification: https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_mesh_quantization
	 */


	class GLTFMeshQuantizationExtension {

		constructor() {

			this.name = EXTENSIONS.KHR_MESH_QUANTIZATION;

		}

	}
	/*********************************/

	/********** INTERPOLATION ********/

	/*********************************/
	// Spline Interpolation
	// Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#appendix-c-spline-interpolation


	class GLTFCubicSplineInterpolant extends THREE.Interpolant {

		constructor( parameterPositions, sampleValues, sampleSize, resultBuffer ) {

			super( parameterPositions, sampleValues, sampleSize, resultBuffer );

		}

		copySampleValue_( index ) {

			// Copies a sample value to the result buffer. See description of glTF
			// CUBICSPLINE values layout in interpolate_() function below.
			const result = this.resultBuffer,
				values = this.sampleValues,
				valueSize = this.valueSize,
				offset = index * valueSize * 3 + valueSize;

			for ( let i = 0; i !== valueSize; i ++ ) {

				result[ i ] = values[ offset + i ];

			}

			return result;

		}

	}

	GLTFCubicSplineInterpolant.prototype.beforeStart_ = GLTFCubicSplineInterpolant.prototype.copySampleValue_;
	GLTFCubicSplineInterpolant.prototype.afterEnd_ = GLTFCubicSplineInterpolant.prototype.copySampleValue_;

	GLTFCubicSplineInterpolant.prototype.interpolate_ = function ( i1, t0, t, t1 ) {

		const result = this.resultBuffer;
		const values = this.sampleValues;
		const stride = this.valueSize;
		const stride2 = stride * 2;
		const stride3 = stride * 3;
		const td = t1 - t0;
		const p = ( t - t0 ) / td;
		const pp = p * p;
		const ppp = pp * p;
		const offset1 = i1 * stride3;
		const offset0 = offset1 - stride3;
		const s2 = - 2 * ppp + 3 * pp;
		const s3 = ppp - pp;
		const s0 = 1 - s2;
		const s1 = s3 - pp + p; // Layout of keyframe output values for CUBICSPLINE animations:
		//   [ inTangent_1, splineVertex_1, outTangent_1, inTangent_2, splineVertex_2, ... ]

		for ( let i = 0; i !== stride; i ++ ) {

			const p0 = values[ offset0 + i + stride ]; // splineVertex_k

			const m0 = values[ offset0 + i + stride2 ] * td; // outTangent_k * (t_k+1 - t_k)

			const p1 = values[ offset1 + i + stride ]; // splineVertex_k+1

			const m1 = values[ offset1 + i ] * td; // inTangent_k+1 * (t_k+1 - t_k)

			result[ i ] = s0 * p0 + s1 * m0 + s2 * p1 + s3 * m1;

		}

		return result;

	};
	/*********************************/

	/********** INTERNALS ************/

	/*********************************/

	/* CONSTANTS */


	const WEBGL_CONSTANTS = {
		FLOAT: 5126,
		//FLOAT_MAT2: 35674,
		FLOAT_MAT3: 35675,
		FLOAT_MAT4: 35676,
		FLOAT_VEC2: 35664,
		FLOAT_VEC3: 35665,
		FLOAT_VEC4: 35666,
		LINEAR: 9729,
		REPEAT: 10497,
		SAMPLER_2D: 35678,
		POINTS: 0,
		LINES: 1,
		LINE_LOOP: 2,
		LINE_STRIP: 3,
		TRIANGLES: 4,
		TRIANGLE_STRIP: 5,
		TRIANGLE_FAN: 6,
		UNSIGNED_BYTE: 5121,
		UNSIGNED_SHORT: 5123
	};
	const WEBGL_COMPONENT_TYPES = {
		5120: Int8Array,
		5121: Uint8Array,
		5122: Int16Array,
		5123: Uint16Array,
		5125: Uint32Array,
		5126: Float32Array
	};
	const WEBGL_FILTERS = {
		9728: THREE.NearestFilter,
		9729: THREE.LinearFilter,
		9984: THREE.NearestMipmapNearestFilter,
		9985: THREE.LinearMipmapNearestFilter,
		9986: THREE.NearestMipmapLinearFilter,
		9987: THREE.LinearMipmapLinearFilter
	};
	const WEBGL_WRAPPINGS = {
		33071: THREE.ClampToEdgeWrapping,
		33648: THREE.MirroredRepeatWrapping,
		10497: THREE.RepeatWrapping
	};
	const WEBGL_TYPE_SIZES = {
		'SCALAR': 1,
		'VEC2': 2,
		'VEC3': 3,
		'VEC4': 4,
		'MAT2': 4,
		'MAT3': 9,
		'MAT4': 16
	};
	const ATTRIBUTES = {
		POSITION: 'position',
		NORMAL: 'normal',
		TANGENT: 'tangent',
		TEXCOORD_0: 'uv',
		TEXCOORD_1: 'uv2',
		COLOR_0: 'color',
		WEIGHTS_0: 'skinWeight',
		JOINTS_0: 'skinIndex'
	};
	const PATH_PROPERTIES = {
		scale: 'scale',
		translation: 'position',
		rotation: 'quaternion',
		weights: 'morphTargetInfluences'
	};
	const INTERPOLATION = {
		CUBICSPLINE: undefined,
		// We use a custom interpolant (GLTFCubicSplineInterpolation) for CUBICSPLINE tracks. Each
		// keyframe track will be initialized with a default interpolation type, then modified.
		LINEAR: THREE.InterpolateLinear,
		STEP: THREE.InterpolateDiscrete
	};
	const ALPHA_MODES = {
		OPAQUE: 'OPAQUE',
		MASK: 'MASK',
		BLEND: 'BLEND'
	};
	/* UTILITY FUNCTIONS */

	function resolveURL( url, path ) {

		// Invalid URL
		if ( typeof url !== 'string' || url === '' ) return ''; // Host Relative URL

		if ( /^https?:\/\//i.test( path ) && /^\//.test( url ) ) {

			path = path.replace( /(^https?:\/\/[^\/]+).*/i, '$1' );

		} // Absolute URL http://,https://,//


		if ( /^(https?:)?\/\//i.test( url ) ) return url; // Data URI

		if ( /^data:.*,.*$/i.test( url ) ) return url; // Blob URL

		if ( /^blob:.*$/i.test( url ) ) return url; // Relative URL

		return path + url;

	}
	/**
	 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#default-material
	 */


	function createDefaultMaterial( cache ) {

		if ( cache[ 'DefaultMaterial' ] === undefined ) {

			cache[ 'DefaultMaterial' ] = new THREE.MeshStandardMaterial( {
				color: 0xFFFFFF,
				emissive: 0x000000,
				metalness: 1,
				roughness: 1,
				transparent: false,
				depthTest: true,
				side: THREE.FrontSide
			} );

		}

		return cache[ 'DefaultMaterial' ];

	}

	function addUnknownExtensionsToUserData( knownExtensions, object, objectDef ) {

		// Add unknown glTF extensions to an object's userData.
		for ( const name in objectDef.extensions ) {

			if ( knownExtensions[ name ] === undefined ) {

				object.userData.gltfExtensions = object.userData.gltfExtensions || {};
				object.userData.gltfExtensions[ name ] = objectDef.extensions[ name ];

			}

		}

	}
	/**
	 * @param {Object3D|Material|BufferGeometry} object
	 * @param {GLTF.definition} gltfDef
	 */


	function assignExtrasToUserData( object, gltfDef ) {

		if ( gltfDef.extras !== undefined ) {

			if ( typeof gltfDef.extras === 'object' ) {

				Object.assign( object.userData, gltfDef.extras );

			} else {

				console.warn( 'THREE.GLTFLoader: Ignoring primitive type .extras, ' + gltfDef.extras );

			}

		}

	}
	/**
	 * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#morph-targets
	 *
	 * @param {BufferGeometry} geometry
	 * @param {Array<GLTF.Target>} targets
	 * @param {GLTFParser} parser
	 * @return {Promise<BufferGeometry>}
	 */


	function addMorphTargets( geometry, targets, parser ) {

		let hasMorphPosition = false;
		let hasMorphNormal = false;

		for ( let i = 0, il = targets.length; i < il; i ++ ) {

			const target = targets[ i ];
			if ( target.POSITION !== undefined ) hasMorphPosition = true;
			if ( target.NORMAL !== undefined ) hasMorphNormal = true;
			if ( hasMorphPosition && hasMorphNormal ) break;

		}

		if ( ! hasMorphPosition && ! hasMorphNormal ) return Promise.resolve( geometry );
		const pendingPositionAccessors = [];
		const pendingNormalAccessors = [];

		for ( let i = 0, il = targets.length; i < il; i ++ ) {

			const target = targets[ i ];

			if ( hasMorphPosition ) {

				const pendingAccessor = target.POSITION !== undefined ? parser.getDependency( 'accessor', target.POSITION ) : geometry.attributes.position;
				pendingPositionAccessors.push( pendingAccessor );

			}

			if ( hasMorphNormal ) {

				const pendingAccessor = target.NORMAL !== undefined ? parser.getDependency( 'accessor', target.NORMAL ) : geometry.attributes.normal;
				pendingNormalAccessors.push( pendingAccessor );

			}

		}

		return Promise.all( [ Promise.all( pendingPositionAccessors ), Promise.all( pendingNormalAccessors ) ] ).then( function ( accessors ) {

			const morphPositions = accessors[ 0 ];
			const morphNormals = accessors[ 1 ];
			if ( hasMorphPosition ) geometry.morphAttributes.position = morphPositions;
			if ( hasMorphNormal ) geometry.morphAttributes.normal = morphNormals;
			geometry.morphTargetsRelative = true;
			return geometry;

		} );

	}
	/**
	 * @param {Mesh} mesh
	 * @param {GLTF.Mesh} meshDef
	 */


	function updateMorphTargets( mesh, meshDef ) {

		mesh.updateMorphTargets();

		if ( meshDef.weights !== undefined ) {

			for ( let i = 0, il = meshDef.weights.length; i < il; i ++ ) {

				mesh.morphTargetInfluences[ i ] = meshDef.weights[ i ];

			}

		} // .extras has user-defined data, so check that .extras.targetNames is an array.


		if ( meshDef.extras && Array.isArray( meshDef.extras.targetNames ) ) {

			const targetNames = meshDef.extras.targetNames;

			if ( mesh.morphTargetInfluences.length === targetNames.length ) {

				mesh.morphTargetDictionary = {};

				for ( let i = 0, il = targetNames.length; i < il; i ++ ) {

					mesh.morphTargetDictionary[ targetNames[ i ] ] = i;

				}

			} else {

				console.warn( 'THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.' );

			}

		}

	}

	function createPrimitiveKey( primitiveDef ) {

		const dracoExtension = primitiveDef.extensions && primitiveDef.extensions[ EXTENSIONS.KHR_DRACO_MESH_COMPRESSION ];
		let geometryKey;

		if ( dracoExtension ) {

			geometryKey = 'draco:' + dracoExtension.bufferView + ':' + dracoExtension.indices + ':' + createAttributesKey( dracoExtension.attributes );

		} else {

			geometryKey = primitiveDef.indices + ':' + createAttributesKey( primitiveDef.attributes ) + ':' + primitiveDef.mode;

		}

		return geometryKey;

	}

	function createAttributesKey( attributes ) {

		let attributesKey = '';
		const keys = Object.keys( attributes ).sort();

		for ( let i = 0, il = keys.length; i < il; i ++ ) {

			attributesKey += keys[ i ] + ':' + attributes[ keys[ i ] ] + ';';

		}

		return attributesKey;

	}

	function getNormalizedComponentScale( constructor ) {

		// Reference:
		// https://github.com/KhronosGroup/glTF/tree/master/extensions/2.0/Khronos/KHR_mesh_quantization#encoding-quantized-data
		switch ( constructor ) {

			case Int8Array:
				return 1 / 127;

			case Uint8Array:
				return 1 / 255;

			case Int16Array:
				return 1 / 32767;

			case Uint16Array:
				return 1 / 65535;

			default:
				throw new Error( 'THREE.GLTFLoader: Unsupported normalized accessor component type.' );

		}

	}
	/* GLTF PARSER */


	class GLTFParser {

		constructor( json = {}, options = {} ) {

			this.json = json;
			this.extensions = {};
			this.plugins = {};
			this.options = options; // loader object cache

			this.cache = new GLTFRegistry(); // associations between Three.js objects and glTF elements

			this.associations = new Map(); // THREE.BufferGeometry caching

			this.primitiveCache = {}; // THREE.Object3D instance caches

			this.meshCache = {
				refs: {},
				uses: {}
			};
			this.cameraCache = {
				refs: {},
				uses: {}
			};
			this.lightCache = {
				refs: {},
				uses: {}
			}; // Track node names, to ensure no duplicates

			this.nodeNamesUsed = {}; // Use an THREE.ImageBitmapLoader if imageBitmaps are supported. Moves much of the
			// expensive work of uploading a texture to the GPU off the main thread.

			if ( typeof createImageBitmap !== 'undefined' && /Firefox/.test( navigator.userAgent ) === false ) {

				this.textureLoader = new THREE.ImageBitmapLoader( this.options.manager );

			} else {

				this.textureLoader = new THREE.TextureLoader( this.options.manager );

			}

			this.textureLoader.setCrossOrigin( this.options.crossOrigin );
			this.textureLoader.setRequestHeader( this.options.requestHeader );
			this.fileLoader = new THREE.FileLoader( this.options.manager );
			this.fileLoader.setResponseType( 'arraybuffer' );

			if ( this.options.crossOrigin === 'use-credentials' ) {

				this.fileLoader.setWithCredentials( true );

			}

		}

		setExtensions( extensions ) {

			this.extensions = extensions;

		}

		setPlugins( plugins ) {

			this.plugins = plugins;

		}

		parse( onLoad, onError ) {

			const parser = this;
			const json = this.json;
			const extensions = this.extensions; // Clear the loader cache

			this.cache.removeAll(); // Mark the special nodes/meshes in json for efficient parse

			this._invokeAll( function ( ext ) {

				return ext._markDefs && ext._markDefs();

			} );

			Promise.all( this._invokeAll( function ( ext ) {

				return ext.beforeRoot && ext.beforeRoot();

			} ) ).then( function () {

				return Promise.all( [ parser.getDependencies( 'scene' ), parser.getDependencies( 'animation' ), parser.getDependencies( 'camera' ) ] );

			} ).then( function ( dependencies ) {

				const result = {
					scene: dependencies[ 0 ][ json.scene || 0 ],
					scenes: dependencies[ 0 ],
					animations: dependencies[ 1 ],
					cameras: dependencies[ 2 ],
					asset: json.asset,
					parser: parser,
					userData: {}
				};
				addUnknownExtensionsToUserData( extensions, result, json );
				assignExtrasToUserData( result, json );
				Promise.all( parser._invokeAll( function ( ext ) {

					return ext.afterRoot && ext.afterRoot( result );

				} ) ).then( function () {

					onLoad( result );

				} );

			} ).catch( onError );

		}
		/**
   * Marks the special nodes/meshes in json for efficient parse.
   */


		_markDefs() {

			const nodeDefs = this.json.nodes || [];
			const skinDefs = this.json.skins || [];
			const meshDefs = this.json.meshes || []; // Nothing in the node definition indicates whether it is a THREE.Bone or an
			// THREE.Object3D. Use the skins' joint references to mark bones.

			for ( let skinIndex = 0, skinLength = skinDefs.length; skinIndex < skinLength; skinIndex ++ ) {

				const joints = skinDefs[ skinIndex ].joints;

				for ( let i = 0, il = joints.length; i < il; i ++ ) {

					nodeDefs[ joints[ i ] ].isBone = true;

				}

			} // Iterate over all nodes, marking references to shared resources,
			// as well as skeleton joints.


			for ( let nodeIndex = 0, nodeLength = nodeDefs.length; nodeIndex < nodeLength; nodeIndex ++ ) {

				const nodeDef = nodeDefs[ nodeIndex ];

				if ( nodeDef.mesh !== undefined ) {

					this._addNodeRef( this.meshCache, nodeDef.mesh ); // Nothing in the mesh definition indicates whether it is
					// a THREE.SkinnedMesh or THREE.Mesh. Use the node's mesh reference
					// to mark THREE.SkinnedMesh if node has skin.


					if ( nodeDef.skin !== undefined ) {

						meshDefs[ nodeDef.mesh ].isSkinnedMesh = true;

					}

				}

				if ( nodeDef.camera !== undefined ) {

					this._addNodeRef( this.cameraCache, nodeDef.camera );

				}

			}

		}
		/**
   * Counts references to shared node / THREE.Object3D resources. These resources
   * can be reused, or "instantiated", at multiple nodes in the scene
   * hierarchy. THREE.Mesh, Camera, and Light instances are instantiated and must
   * be marked. Non-scenegraph resources (like Materials, Geometries, and
   * Textures) can be reused directly and are not marked here.
   *
   * Example: CesiumMilkTruck sample model reuses "Wheel" meshes.
   */


		_addNodeRef( cache, index ) {

			if ( index === undefined ) return;

			if ( cache.refs[ index ] === undefined ) {

				cache.refs[ index ] = cache.uses[ index ] = 0;

			}

			cache.refs[ index ] ++;

		}
		/** Returns a reference to a shared resource, cloning it if necessary. */


		_getNodeRef( cache, index, object ) {

			if ( cache.refs[ index ] <= 1 ) return object;
			const ref = object.clone();
			ref.name += '_instance_' + cache.uses[ index ] ++;
			return ref;

		}

		_invokeOne( func ) {

			const extensions = Object.values( this.plugins );
			extensions.push( this );

			for ( let i = 0; i < extensions.length; i ++ ) {

				const result = func( extensions[ i ] );
				if ( result ) return result;

			}

			return null;

		}

		_invokeAll( func ) {

			const extensions = Object.values( this.plugins );
			extensions.unshift( this );
			const pending = [];

			for ( let i = 0; i < extensions.length; i ++ ) {

				const result = func( extensions[ i ] );
				if ( result ) pending.push( result );

			}

			return pending;

		}
		/**
   * Requests the specified dependency asynchronously, with caching.
   * @param {string} type
   * @param {number} index
   * @return {Promise<Object3D|Material|THREE.Texture|AnimationClip|ArrayBuffer|Object>}
   */


		getDependency( type, index ) {

			const cacheKey = type + ':' + index;
			let dependency = this.cache.get( cacheKey );

			if ( ! dependency ) {

				switch ( type ) {

					case 'scene':
						dependency = this.loadScene( index );
						break;

					case 'node':
						dependency = this.loadNode( index );
						break;

					case 'mesh':
						dependency = this._invokeOne( function ( ext ) {

							return ext.loadMesh && ext.loadMesh( index );

						} );
						break;

					case 'accessor':
						dependency = this.loadAccessor( index );
						break;

					case 'bufferView':
						dependency = this._invokeOne( function ( ext ) {

							return ext.loadBufferView && ext.loadBufferView( index );

						} );
						break;

					case 'buffer':
						dependency = this.loadBuffer( index );
						break;

					case 'material':
						dependency = this._invokeOne( function ( ext ) {

							return ext.loadMaterial && ext.loadMaterial( index );

						} );
						break;

					case 'texture':
						dependency = this._invokeOne( function ( ext ) {

							return ext.loadTexture && ext.loadTexture( index );

						} );
						break;

					case 'skin':
						dependency = this.loadSkin( index );
						break;

					case 'animation':
						dependency = this.loadAnimation( index );
						break;

					case 'camera':
						dependency = this.loadCamera( index );
						break;

					default:
						throw new Error( 'Unknown type: ' + type );

				}

				this.cache.add( cacheKey, dependency );

			}

			return dependency;

		}
		/**
   * Requests all dependencies of the specified type asynchronously, with caching.
   * @param {string} type
   * @return {Promise<Array<Object>>}
   */


		getDependencies( type ) {

			let dependencies = this.cache.get( type );

			if ( ! dependencies ) {

				const parser = this;
				const defs = this.json[ type + ( type === 'mesh' ? 'es' : 's' ) ] || [];
				dependencies = Promise.all( defs.map( function ( def, index ) {

					return parser.getDependency( type, index );

				} ) );
				this.cache.add( type, dependencies );

			}

			return dependencies;

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#buffers-and-buffer-views
   * @param {number} bufferIndex
   * @return {Promise<ArrayBuffer>}
   */


		loadBuffer( bufferIndex ) {

			const bufferDef = this.json.buffers[ bufferIndex ];
			const loader = this.fileLoader;

			if ( bufferDef.type && bufferDef.type !== 'arraybuffer' ) {

				throw new Error( 'THREE.GLTFLoader: ' + bufferDef.type + ' buffer type is not supported.' );

			} // If present, GLB container is required to be the first buffer.


			if ( bufferDef.uri === undefined && bufferIndex === 0 ) {

				return Promise.resolve( this.extensions[ EXTENSIONS.KHR_BINARY_GLTF ].body );

			}

			const options = this.options;
			return new Promise( function ( resolve, reject ) {

				loader.load( resolveURL( bufferDef.uri, options.path ), resolve, undefined, function () {

					reject( new Error( 'THREE.GLTFLoader: Failed to load buffer "' + bufferDef.uri + '".' ) );

				} );

			} );

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#buffers-and-buffer-views
   * @param {number} bufferViewIndex
   * @return {Promise<ArrayBuffer>}
   */


		loadBufferView( bufferViewIndex ) {

			const bufferViewDef = this.json.bufferViews[ bufferViewIndex ];
			return this.getDependency( 'buffer', bufferViewDef.buffer ).then( function ( buffer ) {

				const byteLength = bufferViewDef.byteLength || 0;
				const byteOffset = bufferViewDef.byteOffset || 0;
				return buffer.slice( byteOffset, byteOffset + byteLength );

			} );

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#accessors
   * @param {number} accessorIndex
   * @return {Promise<BufferAttribute|InterleavedBufferAttribute>}
   */


		loadAccessor( accessorIndex ) {

			const parser = this;
			const json = this.json;
			const accessorDef = this.json.accessors[ accessorIndex ];

			if ( accessorDef.bufferView === undefined && accessorDef.sparse === undefined ) {

				// Ignore empty accessors, which may be used to declare runtime
				// information about attributes coming from another source (e.g. Draco
				// compression extension).
				return Promise.resolve( null );

			}

			const pendingBufferViews = [];

			if ( accessorDef.bufferView !== undefined ) {

				pendingBufferViews.push( this.getDependency( 'bufferView', accessorDef.bufferView ) );

			} else {

				pendingBufferViews.push( null );

			}

			if ( accessorDef.sparse !== undefined ) {

				pendingBufferViews.push( this.getDependency( 'bufferView', accessorDef.sparse.indices.bufferView ) );
				pendingBufferViews.push( this.getDependency( 'bufferView', accessorDef.sparse.values.bufferView ) );

			}

			return Promise.all( pendingBufferViews ).then( function ( bufferViews ) {

				const bufferView = bufferViews[ 0 ];
				const itemSize = WEBGL_TYPE_SIZES[ accessorDef.type ];
				const TypedArray = WEBGL_COMPONENT_TYPES[ accessorDef.componentType ]; // For VEC3: itemSize is 3, elementBytes is 4, itemBytes is 12.

				const elementBytes = TypedArray.BYTES_PER_ELEMENT;
				const itemBytes = elementBytes * itemSize;
				const byteOffset = accessorDef.byteOffset || 0;
				const byteStride = accessorDef.bufferView !== undefined ? json.bufferViews[ accessorDef.bufferView ].byteStride : undefined;
				const normalized = accessorDef.normalized === true;
				let array, bufferAttribute; // The buffer is not interleaved if the stride is the item size in bytes.

				if ( byteStride && byteStride !== itemBytes ) {

					// Each "slice" of the buffer, as defined by 'count' elements of 'byteStride' bytes, gets its own THREE.InterleavedBuffer
					// This makes sure that IBA.count reflects accessor.count properly
					const ibSlice = Math.floor( byteOffset / byteStride );
					const ibCacheKey = 'InterleavedBuffer:' + accessorDef.bufferView + ':' + accessorDef.componentType + ':' + ibSlice + ':' + accessorDef.count;
					let ib = parser.cache.get( ibCacheKey );

					if ( ! ib ) {

						array = new TypedArray( bufferView, ibSlice * byteStride, accessorDef.count * byteStride / elementBytes ); // Integer parameters to IB/IBA are in array elements, not bytes.

						ib = new THREE.InterleavedBuffer( array, byteStride / elementBytes );
						parser.cache.add( ibCacheKey, ib );

					}

					bufferAttribute = new THREE.InterleavedBufferAttribute( ib, itemSize, byteOffset % byteStride / elementBytes, normalized );

				} else {

					if ( bufferView === null ) {

						array = new TypedArray( accessorDef.count * itemSize );

					} else {

						array = new TypedArray( bufferView, byteOffset, accessorDef.count * itemSize );

					}

					bufferAttribute = new THREE.BufferAttribute( array, itemSize, normalized );

				} // https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#sparse-accessors


				if ( accessorDef.sparse !== undefined ) {

					const itemSizeIndices = WEBGL_TYPE_SIZES.SCALAR;
					const TypedArrayIndices = WEBGL_COMPONENT_TYPES[ accessorDef.sparse.indices.componentType ];
					const byteOffsetIndices = accessorDef.sparse.indices.byteOffset || 0;
					const byteOffsetValues = accessorDef.sparse.values.byteOffset || 0;
					const sparseIndices = new TypedArrayIndices( bufferViews[ 1 ], byteOffsetIndices, accessorDef.sparse.count * itemSizeIndices );
					const sparseValues = new TypedArray( bufferViews[ 2 ], byteOffsetValues, accessorDef.sparse.count * itemSize );

					if ( bufferView !== null ) {

						// Avoid modifying the original ArrayBuffer, if the bufferView wasn't initialized with zeroes.
						bufferAttribute = new THREE.BufferAttribute( bufferAttribute.array.slice(), bufferAttribute.itemSize, bufferAttribute.normalized );

					}

					for ( let i = 0, il = sparseIndices.length; i < il; i ++ ) {

						const index = sparseIndices[ i ];
						bufferAttribute.setX( index, sparseValues[ i * itemSize ] );
						if ( itemSize >= 2 ) bufferAttribute.setY( index, sparseValues[ i * itemSize + 1 ] );
						if ( itemSize >= 3 ) bufferAttribute.setZ( index, sparseValues[ i * itemSize + 2 ] );
						if ( itemSize >= 4 ) bufferAttribute.setW( index, sparseValues[ i * itemSize + 3 ] );
						if ( itemSize >= 5 ) throw new Error( 'THREE.GLTFLoader: Unsupported itemSize in sparse THREE.BufferAttribute.' );

					}

				}

				return bufferAttribute;

			} );

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#textures
   * @param {number} textureIndex
   * @return {Promise<THREE.Texture>}
   */


		loadTexture( textureIndex ) {

			const json = this.json;
			const options = this.options;
			const textureDef = json.textures[ textureIndex ];
			const source = json.images[ textureDef.source ];
			let loader = this.textureLoader;

			if ( source.uri ) {

				const handler = options.manager.getHandler( source.uri );
				if ( handler !== null ) loader = handler;

			}

			return this.loadTextureImage( textureIndex, source, loader );

		}

		loadTextureImage( textureIndex, source, loader ) {

			const parser = this;
			const json = this.json;
			const options = this.options;
			const textureDef = json.textures[ textureIndex ];
			const URL = self.URL || self.webkitURL;
			let sourceURI = source.uri;
			let isObjectURL = false;
			let hasAlpha = true;
			if ( source.mimeType === 'image/jpeg' ) hasAlpha = false;

			if ( source.bufferView !== undefined ) {

				// Load binary image data from bufferView, if provided.
				sourceURI = parser.getDependency( 'bufferView', source.bufferView ).then( function ( bufferView ) {

					if ( source.mimeType === 'image/png' ) {

						// Inspect the PNG 'IHDR' chunk to determine whether the image could have an
						// alpha channel. This check is conservative — the image could have an alpha
						// channel with all values == 1, and the indexed type (colorType == 3) only
						// sometimes contains alpha.
						//
						// https://en.wikipedia.org/wiki/Portable_Network_Graphics#File_header
						const colorType = new DataView( bufferView, 25, 1 ).getUint8( 0, false );
						hasAlpha = colorType === 6 || colorType === 4 || colorType === 3;

					}

					isObjectURL = true;
					const blob = new Blob( [ bufferView ], {
						type: source.mimeType
					} );
					sourceURI = URL.createObjectURL( blob );
					return sourceURI;

				} );

			} else if ( source.uri === undefined ) {

				throw new Error( 'THREE.GLTFLoader: Image ' + textureIndex + ' is missing URI and bufferView' );

			}

			return Promise.resolve( sourceURI ).then( function ( sourceURI ) {

				return new Promise( function ( resolve, reject ) {

					let onLoad = resolve;

					if ( loader.isImageBitmapLoader === true ) {

						onLoad = function ( imageBitmap ) {

							resolve( new THREE.CanvasTexture( imageBitmap ) );

						};

					}

					loader.load( resolveURL( sourceURI, options.path ), onLoad, undefined, reject );

				} );

			} ).then( function ( texture ) {

				// Clean up resources and configure Texture.
				if ( isObjectURL === true ) {

					URL.revokeObjectURL( sourceURI );

				}

				texture.flipY = false;
				if ( textureDef.name ) texture.name = textureDef.name; // When there is definitely no alpha channel in the texture, set THREE.RGBFormat to save space.

				if ( ! hasAlpha ) texture.format = THREE.RGBFormat;
				const samplers = json.samplers || {};
				const sampler = samplers[ textureDef.sampler ] || {};
				texture.magFilter = WEBGL_FILTERS[ sampler.magFilter ] || THREE.LinearFilter;
				texture.minFilter = WEBGL_FILTERS[ sampler.minFilter ] || THREE.LinearMipmapLinearFilter;
				texture.wrapS = WEBGL_WRAPPINGS[ sampler.wrapS ] || THREE.RepeatWrapping;
				texture.wrapT = WEBGL_WRAPPINGS[ sampler.wrapT ] || THREE.RepeatWrapping;
				parser.associations.set( texture, {
					type: 'textures',
					index: textureIndex
				} );
				return texture;

			} );

		}
		/**
   * Asynchronously assigns a texture to the given material parameters.
   * @param {Object} materialParams
   * @param {string} mapName
   * @param {Object} mapDef
   * @return {Promise}
   */


		assignTexture( materialParams, mapName, mapDef ) {

			const parser = this;
			return this.getDependency( 'texture', mapDef.index ).then( function ( texture ) {

				// Materials sample aoMap from UV set 1 and other maps from UV set 0 - this can't be configured
				// However, we will copy UV set 0 to UV set 1 on demand for aoMap
				if ( mapDef.texCoord !== undefined && mapDef.texCoord != 0 && ! ( mapName === 'aoMap' && mapDef.texCoord == 1 ) ) {

					console.warn( 'THREE.GLTFLoader: Custom UV set ' + mapDef.texCoord + ' for texture ' + mapName + ' not yet supported.' );

				}

				if ( parser.extensions[ EXTENSIONS.KHR_TEXTURE_TRANSFORM ] ) {

					const transform = mapDef.extensions !== undefined ? mapDef.extensions[ EXTENSIONS.KHR_TEXTURE_TRANSFORM ] : undefined;

					if ( transform ) {

						const gltfReference = parser.associations.get( texture );
						texture = parser.extensions[ EXTENSIONS.KHR_TEXTURE_TRANSFORM ].extendTexture( texture, transform );
						parser.associations.set( texture, gltfReference );

					}

				}

				materialParams[ mapName ] = texture;

			} );

		}
		/**
   * Assigns final material to a THREE.Mesh, THREE.Line, or THREE.Points instance. The instance
   * already has a material (generated from the glTF material options alone)
   * but reuse of the same glTF material may require multiple threejs materials
   * to accommodate different primitive types, defines, etc. New materials will
   * be created if necessary, and reused from a cache.
   * @param  {Object3D} mesh THREE.Mesh, THREE.Line, or THREE.Points instance.
   */


		assignFinalMaterial( mesh ) {

			const geometry = mesh.geometry;
			let material = mesh.material;
			const useVertexTangents = geometry.attributes.tangent !== undefined;
			const useVertexColors = geometry.attributes.color !== undefined;
			const useFlatShading = geometry.attributes.normal === undefined;
			const useSkinning = mesh.isSkinnedMesh === true;
			const useMorphTargets = Object.keys( geometry.morphAttributes ).length > 0;
			const useMorphNormals = useMorphTargets && geometry.morphAttributes.normal !== undefined;

			if ( mesh.isPoints ) {

				const cacheKey = 'PointsMaterial:' + material.uuid;
				let pointsMaterial = this.cache.get( cacheKey );

				if ( ! pointsMaterial ) {

					pointsMaterial = new THREE.PointsMaterial();
					THREE.Material.prototype.copy.call( pointsMaterial, material );
					pointsMaterial.color.copy( material.color );
					pointsMaterial.map = material.map;
					pointsMaterial.sizeAttenuation = false; // glTF spec says points should be 1px

					this.cache.add( cacheKey, pointsMaterial );

				}

				material = pointsMaterial;

			} else if ( mesh.isLine ) {

				const cacheKey = 'LineBasicMaterial:' + material.uuid;
				let lineMaterial = this.cache.get( cacheKey );

				if ( ! lineMaterial ) {

					lineMaterial = new THREE.LineBasicMaterial();
					THREE.Material.prototype.copy.call( lineMaterial, material );
					lineMaterial.color.copy( material.color );
					this.cache.add( cacheKey, lineMaterial );

				}

				material = lineMaterial;

			} // Clone the material if it will be modified


			if ( useVertexTangents || useVertexColors || useFlatShading || useSkinning || useMorphTargets ) {

				let cacheKey = 'ClonedMaterial:' + material.uuid + ':';
				if ( material.isGLTFSpecularGlossinessMaterial ) cacheKey += 'specular-glossiness:';
				if ( useSkinning ) cacheKey += 'skinning:';
				if ( useVertexTangents ) cacheKey += 'vertex-tangents:';
				if ( useVertexColors ) cacheKey += 'vertex-colors:';
				if ( useFlatShading ) cacheKey += 'flat-shading:';
				if ( useMorphTargets ) cacheKey += 'morph-targets:';
				if ( useMorphNormals ) cacheKey += 'morph-normals:';
				let cachedMaterial = this.cache.get( cacheKey );

				if ( ! cachedMaterial ) {

					cachedMaterial = material.clone();
					if ( useSkinning ) cachedMaterial.skinning = true;
					if ( useVertexColors ) cachedMaterial.vertexColors = true;
					if ( useFlatShading ) cachedMaterial.flatShading = true;
					if ( useMorphTargets ) cachedMaterial.morphTargets = true;
					if ( useMorphNormals ) cachedMaterial.morphNormals = true;

					if ( useVertexTangents ) {

						cachedMaterial.vertexTangents = true; // https://github.com/mrdoob/three.js/issues/11438#issuecomment-507003995

						if ( cachedMaterial.normalScale ) cachedMaterial.normalScale.y *= - 1;
						if ( cachedMaterial.clearcoatNormalScale ) cachedMaterial.clearcoatNormalScale.y *= - 1;

					}

					this.cache.add( cacheKey, cachedMaterial );
					this.associations.set( cachedMaterial, this.associations.get( material ) );

				}

				material = cachedMaterial;

			} // workarounds for mesh and geometry


			if ( material.aoMap && geometry.attributes.uv2 === undefined && geometry.attributes.uv !== undefined ) {

				geometry.setAttribute( 'uv2', geometry.attributes.uv );

			}

			mesh.material = material;

		}

		getMaterialType( ) {

			return THREE.MeshStandardMaterial;

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#materials
   * @param {number} materialIndex
   * @return {Promise<Material>}
   */


		loadMaterial( materialIndex ) {

			const parser = this;
			const json = this.json;
			const extensions = this.extensions;
			const materialDef = json.materials[ materialIndex ];
			let materialType;
			const materialParams = {};
			const materialExtensions = materialDef.extensions || {};
			const pending = [];

			if ( materialExtensions[ EXTENSIONS.KHR_MATERIALS_PBR_SPECULAR_GLOSSINESS ] ) {

				const sgExtension = extensions[ EXTENSIONS.KHR_MATERIALS_PBR_SPECULAR_GLOSSINESS ];
				materialType = sgExtension.getMaterialType();
				pending.push( sgExtension.extendParams( materialParams, materialDef, parser ) );

			} else if ( materialExtensions[ EXTENSIONS.KHR_MATERIALS_UNLIT ] ) {

				const kmuExtension = extensions[ EXTENSIONS.KHR_MATERIALS_UNLIT ];
				materialType = kmuExtension.getMaterialType();
				pending.push( kmuExtension.extendParams( materialParams, materialDef, parser ) );

			} else {

				// Specification:
				// https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#metallic-roughness-material
				const metallicRoughness = materialDef.pbrMetallicRoughness || {};
				materialParams.color = new THREE.Color( 1.0, 1.0, 1.0 );
				materialParams.opacity = 1.0;

				if ( Array.isArray( metallicRoughness.baseColorFactor ) ) {

					const array = metallicRoughness.baseColorFactor;
					materialParams.color.fromArray( array );
					materialParams.opacity = array[ 3 ];

				}

				if ( metallicRoughness.baseColorTexture !== undefined ) {

					pending.push( parser.assignTexture( materialParams, 'map', metallicRoughness.baseColorTexture ) );

				}

				materialParams.metalness = metallicRoughness.metallicFactor !== undefined ? metallicRoughness.metallicFactor : 1.0;
				materialParams.roughness = metallicRoughness.roughnessFactor !== undefined ? metallicRoughness.roughnessFactor : 1.0;

				if ( metallicRoughness.metallicRoughnessTexture !== undefined ) {

					pending.push( parser.assignTexture( materialParams, 'metalnessMap', metallicRoughness.metallicRoughnessTexture ) );
					pending.push( parser.assignTexture( materialParams, 'roughnessMap', metallicRoughness.metallicRoughnessTexture ) );

				}

				materialType = this._invokeOne( function ( ext ) {

					return ext.getMaterialType && ext.getMaterialType( materialIndex );

				} );
				pending.push( Promise.all( this._invokeAll( function ( ext ) {

					return ext.extendMaterialParams && ext.extendMaterialParams( materialIndex, materialParams );

				} ) ) );

			}

			if ( materialDef.doubleSided === true ) {

				materialParams.side = THREE.DoubleSide;

			}

			const alphaMode = materialDef.alphaMode || ALPHA_MODES.OPAQUE;

			if ( alphaMode === ALPHA_MODES.BLEND ) {

				materialParams.transparent = true; // See: https://github.com/mrdoob/three.js/issues/17706

				materialParams.depthWrite = false;

			} else {

				materialParams.transparent = false;

				if ( alphaMode === ALPHA_MODES.MASK ) {

					materialParams.alphaTest = materialDef.alphaCutoff !== undefined ? materialDef.alphaCutoff : 0.5;

				}

			}

			if ( materialDef.normalTexture !== undefined && materialType !== THREE.MeshBasicMaterial ) {

				pending.push( parser.assignTexture( materialParams, 'normalMap', materialDef.normalTexture ) ); // https://github.com/mrdoob/three.js/issues/11438#issuecomment-507003995

				materialParams.normalScale = new THREE.Vector2( 1, - 1 );

				if ( materialDef.normalTexture.scale !== undefined ) {

					materialParams.normalScale.set( materialDef.normalTexture.scale, - materialDef.normalTexture.scale );

				}

			}

			if ( materialDef.occlusionTexture !== undefined && materialType !== THREE.MeshBasicMaterial ) {

				pending.push( parser.assignTexture( materialParams, 'aoMap', materialDef.occlusionTexture ) );

				if ( materialDef.occlusionTexture.strength !== undefined ) {

					materialParams.aoMapIntensity = materialDef.occlusionTexture.strength;

				}

			}

			if ( materialDef.emissiveFactor !== undefined && materialType !== THREE.MeshBasicMaterial ) {

				materialParams.emissive = new THREE.Color().fromArray( materialDef.emissiveFactor );

			}

			if ( materialDef.emissiveTexture !== undefined && materialType !== THREE.MeshBasicMaterial ) {

				pending.push( parser.assignTexture( materialParams, 'emissiveMap', materialDef.emissiveTexture ) );

			}

			return Promise.all( pending ).then( function () {

				let material;

				if ( materialType === GLTFMeshStandardSGMaterial ) {

					material = extensions[ EXTENSIONS.KHR_MATERIALS_PBR_SPECULAR_GLOSSINESS ].createMaterial( materialParams );

				} else {

					material = new materialType( materialParams );

				}

				if ( materialDef.name ) material.name = materialDef.name; // baseColorTexture, emissiveTexture, and specularGlossinessTexture use sRGB encoding.

				if ( material.map ) material.map.encoding = THREE.sRGBEncoding;
				if ( material.emissiveMap ) material.emissiveMap.encoding = THREE.sRGBEncoding;
				assignExtrasToUserData( material, materialDef );
				parser.associations.set( material, {
					type: 'materials',
					index: materialIndex
				} );
				if ( materialDef.extensions ) addUnknownExtensionsToUserData( extensions, material, materialDef );
				return material;

			} );

		}
		/** When THREE.Object3D instances are targeted by animation, they need unique names. */


		createUniqueName( originalName ) {

			const sanitizedName = THREE.PropertyBinding.sanitizeNodeName( originalName || '' );
			let name = sanitizedName;

			for ( let i = 1; this.nodeNamesUsed[ name ]; ++ i ) {

				name = sanitizedName + '_' + i;

			}

			this.nodeNamesUsed[ name ] = true;
			return name;

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#geometry
   *
   * Creates BufferGeometries from primitives.
   *
   * @param {Array<GLTF.Primitive>} primitives
   * @return {Promise<Array<BufferGeometry>>}
   */


		loadGeometries( primitives ) {

			const parser = this;
			const extensions = this.extensions;
			const cache = this.primitiveCache;

			function createDracoPrimitive( primitive ) {

				return extensions[ EXTENSIONS.KHR_DRACO_MESH_COMPRESSION ].decodePrimitive( primitive, parser ).then( function ( geometry ) {

					return addPrimitiveAttributes( geometry, primitive, parser );

				} );

			}

			const pending = [];

			for ( let i = 0, il = primitives.length; i < il; i ++ ) {

				const primitive = primitives[ i ];
				const cacheKey = createPrimitiveKey( primitive ); // See if we've already created this geometry

				const cached = cache[ cacheKey ];

				if ( cached ) {

					// Use the cached geometry if it exists
					pending.push( cached.promise );

				} else {

					let geometryPromise;

					if ( primitive.extensions && primitive.extensions[ EXTENSIONS.KHR_DRACO_MESH_COMPRESSION ] ) {

						// Use DRACO geometry if available
						geometryPromise = createDracoPrimitive( primitive );

					} else {

						// Otherwise create a new geometry
						geometryPromise = addPrimitiveAttributes( new THREE.BufferGeometry(), primitive, parser );

					} // Cache this geometry


					cache[ cacheKey ] = {
						primitive: primitive,
						promise: geometryPromise
					};
					pending.push( geometryPromise );

				}

			}

			return Promise.all( pending );

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/blob/master/specification/2.0/README.md#meshes
   * @param {number} meshIndex
   * @return {Promise<Group|Mesh|SkinnedMesh>}
   */


		loadMesh( meshIndex ) {

			const parser = this;
			const json = this.json;
			const extensions = this.extensions;
			const meshDef = json.meshes[ meshIndex ];
			const primitives = meshDef.primitives;
			const pending = [];

			for ( let i = 0, il = primitives.length; i < il; i ++ ) {

				const material = primitives[ i ].material === undefined ? createDefaultMaterial( this.cache ) : this.getDependency( 'material', primitives[ i ].material );
				pending.push( material );

			}

			pending.push( parser.loadGeometries( primitives ) );
			return Promise.all( pending ).then( function ( results ) {

				const materials = results.slice( 0, results.length - 1 );
				const geometries = results[ results.length - 1 ];
				const meshes = [];

				for ( let i = 0, il = geometries.length; i < il; i ++ ) {

					const geometry = geometries[ i ];
					const primitive = primitives[ i ]; // 1. create THREE.Mesh

					let mesh;
					const material = materials[ i ];

					if ( primitive.mode === WEBGL_CONSTANTS.TRIANGLES || primitive.mode === WEBGL_CONSTANTS.TRIANGLE_STRIP || primitive.mode === WEBGL_CONSTANTS.TRIANGLE_FAN || primitive.mode === undefined ) {

						// .isSkinnedMesh isn't in glTF spec. See ._markDefs()
						mesh = meshDef.isSkinnedMesh === true ? new THREE.SkinnedMesh( geometry, material ) : new THREE.Mesh( geometry, material );

						if ( mesh.isSkinnedMesh === true && ! mesh.geometry.attributes.skinWeight.normalized ) {

							// we normalize floating point skin weight array to fix malformed assets (see #15319)
							// it's important to skip this for non-float32 data since normalizeSkinWeights assumes non-normalized inputs
							mesh.normalizeSkinWeights();

						}

						if ( primitive.mode === WEBGL_CONSTANTS.TRIANGLE_STRIP ) {

							mesh.geometry = toTrianglesDrawMode( mesh.geometry, THREE.TriangleStripDrawMode );

						} else if ( primitive.mode === WEBGL_CONSTANTS.TRIANGLE_FAN ) {

							mesh.geometry = toTrianglesDrawMode( mesh.geometry, THREE.TriangleFanDrawMode );

						}

					} else if ( primitive.mode === WEBGL_CONSTANTS.LINES ) {

						mesh = new THREE.LineSegments( geometry, material );

					} else if ( primitive.mode === WEBGL_CONSTANTS.LINE_STRIP ) {

						mesh = new THREE.Line( geometry, material );

					} else if ( primitive.mode === WEBGL_CONSTANTS.LINE_LOOP ) {

						mesh = new THREE.LineLoop( geometry, material );

					} else if ( primitive.mode === WEBGL_CONSTANTS.POINTS ) {

						mesh = new THREE.Points( geometry, material );

					} else {

						throw new Error( 'THREE.GLTFLoader: Primitive mode unsupported: ' + primitive.mode );

					}

					if ( Object.keys( mesh.geometry.morphAttributes ).length > 0 ) {

						updateMorphTargets( mesh, meshDef );

					}

					mesh.name = parser.createUniqueName( meshDef.name || 'mesh_' + meshIndex );
					assignExtrasToUserData( mesh, meshDef );
					if ( primitive.extensions ) addUnknownExtensionsToUserData( extensions, mesh, primitive );
					parser.assignFinalMaterial( mesh );
					meshes.push( mesh );

				}

				if ( meshes.length === 1 ) {

					return meshes[ 0 ];

				}

				const group = new THREE.Group();

				for ( let i = 0, il = meshes.length; i < il; i ++ ) {

					group.add( meshes[ i ] );

				}

				return group;

			} );

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#cameras
   * @param {number} cameraIndex
   * @return {Promise<THREE.Camera>}
   */


		loadCamera( cameraIndex ) {

			let camera;
			const cameraDef = this.json.cameras[ cameraIndex ];
			const params = cameraDef[ cameraDef.type ];

			if ( ! params ) {

				console.warn( 'THREE.GLTFLoader: Missing camera parameters.' );
				return;

			}

			if ( cameraDef.type === 'perspective' ) {

				camera = new THREE.PerspectiveCamera( THREE.MathUtils.radToDeg( params.yfov ), params.aspectRatio || 1, params.znear || 1, params.zfar || 2e6 );

			} else if ( cameraDef.type === 'orthographic' ) {

				camera = new THREE.OrthographicCamera( - params.xmag, params.xmag, params.ymag, - params.ymag, params.znear, params.zfar );

			}

			if ( cameraDef.name ) camera.name = this.createUniqueName( cameraDef.name );
			assignExtrasToUserData( camera, cameraDef );
			return Promise.resolve( camera );

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#skins
   * @param {number} skinIndex
   * @return {Promise<Object>}
   */


		loadSkin( skinIndex ) {

			const skinDef = this.json.skins[ skinIndex ];
			const skinEntry = {
				joints: skinDef.joints
			};

			if ( skinDef.inverseBindMatrices === undefined ) {

				return Promise.resolve( skinEntry );

			}

			return this.getDependency( 'accessor', skinDef.inverseBindMatrices ).then( function ( accessor ) {

				skinEntry.inverseBindMatrices = accessor;
				return skinEntry;

			} );

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#animations
   * @param {number} animationIndex
   * @return {Promise<AnimationClip>}
   */


		loadAnimation( animationIndex ) {

			const json = this.json;
			const animationDef = json.animations[ animationIndex ];
			const pendingNodes = [];
			const pendingInputAccessors = [];
			const pendingOutputAccessors = [];
			const pendingSamplers = [];
			const pendingTargets = [];

			for ( let i = 0, il = animationDef.channels.length; i < il; i ++ ) {

				const channel = animationDef.channels[ i ];
				const sampler = animationDef.samplers[ channel.sampler ];
				const target = channel.target;
				const name = target.node !== undefined ? target.node : target.id; // NOTE: target.id is deprecated.

				const input = animationDef.parameters !== undefined ? animationDef.parameters[ sampler.input ] : sampler.input;
				const output = animationDef.parameters !== undefined ? animationDef.parameters[ sampler.output ] : sampler.output;
				pendingNodes.push( this.getDependency( 'node', name ) );
				pendingInputAccessors.push( this.getDependency( 'accessor', input ) );
				pendingOutputAccessors.push( this.getDependency( 'accessor', output ) );
				pendingSamplers.push( sampler );
				pendingTargets.push( target );

			}

			return Promise.all( [ Promise.all( pendingNodes ), Promise.all( pendingInputAccessors ), Promise.all( pendingOutputAccessors ), Promise.all( pendingSamplers ), Promise.all( pendingTargets ) ] ).then( function ( dependencies ) {

				const nodes = dependencies[ 0 ];
				const inputAccessors = dependencies[ 1 ];
				const outputAccessors = dependencies[ 2 ];
				const samplers = dependencies[ 3 ];
				const targets = dependencies[ 4 ];
				const tracks = [];

				for ( let i = 0, il = nodes.length; i < il; i ++ ) {

					const node = nodes[ i ];
					const inputAccessor = inputAccessors[ i ];
					const outputAccessor = outputAccessors[ i ];
					const sampler = samplers[ i ];
					const target = targets[ i ];
					if ( node === undefined ) continue;
					node.updateMatrix();
					node.matrixAutoUpdate = true;
					let TypedKeyframeTrack;

					switch ( PATH_PROPERTIES[ target.path ] ) {

						case PATH_PROPERTIES.weights:
							TypedKeyframeTrack = THREE.NumberKeyframeTrack;
							break;

						case PATH_PROPERTIES.rotation:
							TypedKeyframeTrack = THREE.QuaternionKeyframeTrack;
							break;

						case PATH_PROPERTIES.position:
						case PATH_PROPERTIES.scale:
						default:
							TypedKeyframeTrack = THREE.VectorKeyframeTrack;
							break;

					}

					const targetName = node.name ? node.name : node.uuid;
					const interpolation = sampler.interpolation !== undefined ? INTERPOLATION[ sampler.interpolation ] : THREE.InterpolateLinear;
					const targetNames = [];

					if ( PATH_PROPERTIES[ target.path ] === PATH_PROPERTIES.weights ) {

						// Node may be a THREE.Group (glTF mesh with several primitives) or a THREE.Mesh.
						node.traverse( function ( object ) {

							if ( object.isMesh === true && object.morphTargetInfluences ) {

								targetNames.push( object.name ? object.name : object.uuid );

							}

						} );

					} else {

						targetNames.push( targetName );

					}

					let outputArray = outputAccessor.array;

					if ( outputAccessor.normalized ) {

						const scale = getNormalizedComponentScale( outputArray.constructor );
						const scaled = new Float32Array( outputArray.length );

						for ( let j = 0, jl = outputArray.length; j < jl; j ++ ) {

							scaled[ j ] = outputArray[ j ] * scale;

						}

						outputArray = scaled;

					}

					for ( let j = 0, jl = targetNames.length; j < jl; j ++ ) {

						const track = new TypedKeyframeTrack( targetNames[ j ] + '.' + PATH_PROPERTIES[ target.path ], inputAccessor.array, outputArray, interpolation ); // Override interpolation with custom factory method.

						if ( sampler.interpolation === 'CUBICSPLINE' ) {

							track.createInterpolant = function InterpolantFactoryMethodGLTFCubicSpline( result ) {

								// A CUBICSPLINE keyframe in glTF has three output values for each input value,
								// representing inTangent, splineVertex, and outTangent. As a result, track.getValueSize()
								// must be divided by three to get the interpolant's sampleSize argument.
								return new GLTFCubicSplineInterpolant( this.times, this.values, this.getValueSize() / 3, result );

							}; // Mark as CUBICSPLINE. `track.getInterpolation()` doesn't support custom interpolants.


							track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline = true;

						}

						tracks.push( track );

					}

				}

				const name = animationDef.name ? animationDef.name : 'animation_' + animationIndex;
				return new THREE.AnimationClip( name, undefined, tracks );

			} );

		}

		createNodeMesh( nodeIndex ) {

			const json = this.json;
			const parser = this;
			const nodeDef = json.nodes[ nodeIndex ];
			if ( nodeDef.mesh === undefined ) return null;
			return parser.getDependency( 'mesh', nodeDef.mesh ).then( function ( mesh ) {

				const node = parser._getNodeRef( parser.meshCache, nodeDef.mesh, mesh ); // if weights are provided on the node, override weights on the mesh.


				if ( nodeDef.weights !== undefined ) {

					node.traverse( function ( o ) {

						if ( ! o.isMesh ) return;

						for ( let i = 0, il = nodeDef.weights.length; i < il; i ++ ) {

							o.morphTargetInfluences[ i ] = nodeDef.weights[ i ];

						}

					} );

				}

				return node;

			} );

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#nodes-and-hierarchy
   * @param {number} nodeIndex
   * @return {Promise<Object3D>}
   */


		loadNode( nodeIndex ) {

			const json = this.json;
			const extensions = this.extensions;
			const parser = this;
			const nodeDef = json.nodes[ nodeIndex ]; // reserve node's name before its dependencies, so the root has the intended name.

			const nodeName = nodeDef.name ? parser.createUniqueName( nodeDef.name ) : '';
			return function () {

				const pending = [];

				const meshPromise = parser._invokeOne( function ( ext ) {

					return ext.createNodeMesh && ext.createNodeMesh( nodeIndex );

				} );

				if ( meshPromise ) {

					pending.push( meshPromise );

				}

				if ( nodeDef.camera !== undefined ) {

					pending.push( parser.getDependency( 'camera', nodeDef.camera ).then( function ( camera ) {

						return parser._getNodeRef( parser.cameraCache, nodeDef.camera, camera );

					} ) );

				}

				parser._invokeAll( function ( ext ) {

					return ext.createNodeAttachment && ext.createNodeAttachment( nodeIndex );

				} ).forEach( function ( promise ) {

					pending.push( promise );

				} );

				return Promise.all( pending );

			}().then( function ( objects ) {

				let node; // .isBone isn't in glTF spec. See ._markDefs

				if ( nodeDef.isBone === true ) {

					node = new THREE.Bone();

				} else if ( objects.length > 1 ) {

					node = new THREE.Group();

				} else if ( objects.length === 1 ) {

					node = objects[ 0 ];

				} else {

					node = new THREE.Object3D();

				}

				if ( node !== objects[ 0 ] ) {

					for ( let i = 0, il = objects.length; i < il; i ++ ) {

						node.add( objects[ i ] );

					}

				}

				if ( nodeDef.name ) {

					node.userData.name = nodeDef.name;
					node.name = nodeName;

				}

				assignExtrasToUserData( node, nodeDef );
				if ( nodeDef.extensions ) addUnknownExtensionsToUserData( extensions, node, nodeDef );

				if ( nodeDef.matrix !== undefined ) {

					const matrix = new THREE.Matrix4();
					matrix.fromArray( nodeDef.matrix );
					node.applyMatrix4( matrix );

				} else {

					if ( nodeDef.translation !== undefined ) {

						node.position.fromArray( nodeDef.translation );

					}

					if ( nodeDef.rotation !== undefined ) {

						node.quaternion.fromArray( nodeDef.rotation );

					}

					if ( nodeDef.scale !== undefined ) {

						node.scale.fromArray( nodeDef.scale );

					}

				}

				parser.associations.set( node, {
					type: 'nodes',
					index: nodeIndex
				} );
				return node;

			} );

		}
		/**
   * Specification: https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#scenes
   * @param {number} sceneIndex
   * @return {Promise<Group>}
   */


		loadScene( sceneIndex ) {

			const json = this.json;
			const extensions = this.extensions;
			const sceneDef = this.json.scenes[ sceneIndex ];
			const parser = this; // THREE.Loader returns THREE.Group, not Scene.
			// See: https://github.com/mrdoob/three.js/issues/18342#issuecomment-578981172

			const scene = new THREE.Group();
			if ( sceneDef.name ) scene.name = parser.createUniqueName( sceneDef.name );
			assignExtrasToUserData( scene, sceneDef );
			if ( sceneDef.extensions ) addUnknownExtensionsToUserData( extensions, scene, sceneDef );
			const nodeIds = sceneDef.nodes || [];
			const pending = [];

			for ( let i = 0, il = nodeIds.length; i < il; i ++ ) {

				pending.push( buildNodeHierachy( nodeIds[ i ], scene, json, parser ) );

			}

			return Promise.all( pending ).then( function () {

				return scene;

			} );

		}

	}

	function buildNodeHierachy( nodeId, parentObject, json, parser ) {

		const nodeDef = json.nodes[ nodeId ];
		return parser.getDependency( 'node', nodeId ).then( function ( node ) {

			if ( nodeDef.skin === undefined ) return node; // build skeleton here as well

			let skinEntry;
			return parser.getDependency( 'skin', nodeDef.skin ).then( function ( skin ) {

				skinEntry = skin;
				const pendingJoints = [];

				for ( let i = 0, il = skinEntry.joints.length; i < il; i ++ ) {

					pendingJoints.push( parser.getDependency( 'node', skinEntry.joints[ i ] ) );

				}

				return Promise.all( pendingJoints );

			} ).then( function ( jointNodes ) {

				node.traverse( function ( mesh ) {

					if ( ! mesh.isMesh ) return;
					const bones = [];
					const boneInverses = [];

					for ( let j = 0, jl = jointNodes.length; j < jl; j ++ ) {

						const jointNode = jointNodes[ j ];

						if ( jointNode ) {

							bones.push( jointNode );
							const mat = new THREE.Matrix4();

							if ( skinEntry.inverseBindMatrices !== undefined ) {

								mat.fromArray( skinEntry.inverseBindMatrices.array, j * 16 );

							}

							boneInverses.push( mat );

						} else {

							console.warn( 'THREE.GLTFLoader: Joint "%s" could not be found.', skinEntry.joints[ j ] );

						}

					}

					mesh.bind( new THREE.Skeleton( bones, boneInverses ), mesh.matrixWorld );

				} );
				return node;

			} );

		} ).then( function ( node ) {

			// build node hierachy
			parentObject.add( node );
			const pending = [];

			if ( nodeDef.children ) {

				const children = nodeDef.children;

				for ( let i = 0, il = children.length; i < il; i ++ ) {

					const child = children[ i ];
					pending.push( buildNodeHierachy( child, node, json, parser ) );

				}

			}

			return Promise.all( pending );

		} );

	}
	/**
 * @param {BufferGeometry} geometry
 * @param {GLTF.Primitive} primitiveDef
 * @param {GLTFParser} parser
 */


	function computeBounds( geometry, primitiveDef, parser ) {

		const attributes = primitiveDef.attributes;
		const box = new THREE.Box3();

		if ( attributes.POSITION !== undefined ) {

			const accessor = parser.json.accessors[ attributes.POSITION ];
			const min = accessor.min;
			const max = accessor.max; // glTF requires 'min' and 'max', but VRM (which extends glTF) currently ignores that requirement.

			if ( min !== undefined && max !== undefined ) {

				box.set( new THREE.Vector3( min[ 0 ], min[ 1 ], min[ 2 ] ), new THREE.Vector3( max[ 0 ], max[ 1 ], max[ 2 ] ) );

				if ( accessor.normalized ) {

					const boxScale = getNormalizedComponentScale( WEBGL_COMPONENT_TYPES[ accessor.componentType ] );
					box.min.multiplyScalar( boxScale );
					box.max.multiplyScalar( boxScale );

				}

			} else {

				console.warn( 'THREE.GLTFLoader: Missing min/max properties for accessor POSITION.' );
				return;

			}

		} else {

			return;

		}

		const targets = primitiveDef.targets;

		if ( targets !== undefined ) {

			const maxDisplacement = new THREE.Vector3();
			const vector = new THREE.Vector3();

			for ( let i = 0, il = targets.length; i < il; i ++ ) {

				const target = targets[ i ];

				if ( target.POSITION !== undefined ) {

					const accessor = parser.json.accessors[ target.POSITION ];
					const min = accessor.min;
					const max = accessor.max; // glTF requires 'min' and 'max', but VRM (which extends glTF) currently ignores that requirement.

					if ( min !== undefined && max !== undefined ) {

						// we need to get max of absolute components because target weight is [-1,1]
						vector.setX( Math.max( Math.abs( min[ 0 ] ), Math.abs( max[ 0 ] ) ) );
						vector.setY( Math.max( Math.abs( min[ 1 ] ), Math.abs( max[ 1 ] ) ) );
						vector.setZ( Math.max( Math.abs( min[ 2 ] ), Math.abs( max[ 2 ] ) ) );

						if ( accessor.normalized ) {

							const boxScale = getNormalizedComponentScale( WEBGL_COMPONENT_TYPES[ accessor.componentType ] );
							vector.multiplyScalar( boxScale );

						} // Note: this assumes that the sum of all weights is at most 1. This isn't quite correct - it's more conservative
						// to assume that each target can have a max weight of 1. However, for some use cases - notably, when morph targets
						// are used to implement key-frame animations and as such only two are active at a time - this results in very large
						// boxes. So for now we make a box that's sometimes a touch too small but is hopefully mostly of reasonable size.


						maxDisplacement.max( vector );

					} else {

						console.warn( 'THREE.GLTFLoader: Missing min/max properties for accessor POSITION.' );

					}

				}

			} // As per comment above this box isn't conservative, but has a reasonable size for a very large number of morph targets.


			box.expandByVector( maxDisplacement );

		}

		geometry.boundingBox = box;
		const sphere = new THREE.Sphere();
		box.getCenter( sphere.center );
		sphere.radius = box.min.distanceTo( box.max ) / 2;
		geometry.boundingSphere = sphere;

	}
	/**
 * @param {BufferGeometry} geometry
 * @param {GLTF.Primitive} primitiveDef
 * @param {GLTFParser} parser
 * @return {Promise<BufferGeometry>}
 */


	function addPrimitiveAttributes( geometry, primitiveDef, parser ) {

		const attributes = primitiveDef.attributes;
		const pending = [];

		function assignAttributeAccessor( accessorIndex, attributeName ) {

			return parser.getDependency( 'accessor', accessorIndex ).then( function ( accessor ) {

				geometry.setAttribute( attributeName, accessor );

			} );

		}

		for ( const gltfAttributeName in attributes ) {

			const threeAttributeName = ATTRIBUTES[ gltfAttributeName ] || gltfAttributeName.toLowerCase(); // Skip attributes already provided by e.g. Draco extension.

			if ( threeAttributeName in geometry.attributes ) continue;
			pending.push( assignAttributeAccessor( attributes[ gltfAttributeName ], threeAttributeName ) );

		}

		if ( primitiveDef.indices !== undefined && ! geometry.index ) {

			const accessor = parser.getDependency( 'accessor', primitiveDef.indices ).then( function ( accessor ) {

				geometry.setIndex( accessor );

			} );
			pending.push( accessor );

		}

		assignExtrasToUserData( geometry, primitiveDef );
		computeBounds( geometry, primitiveDef, parser );
		return Promise.all( pending ).then( function () {

			return primitiveDef.targets !== undefined ? addMorphTargets( geometry, primitiveDef.targets, parser ) : geometry;

		} );

	}
	/**
 * @param {BufferGeometry} geometry
 * @param {Number} drawMode
 * @return {BufferGeometry}
 */


	function toTrianglesDrawMode( geometry, drawMode ) {

		let index = geometry.getIndex(); // generate index if not present

		if ( index === null ) {

			const indices = [];
			const position = geometry.getAttribute( 'position' );

			if ( position !== undefined ) {

				for ( let i = 0; i < position.count; i ++ ) {

					indices.push( i );

				}

				geometry.setIndex( indices );
				index = geometry.getIndex();

			} else {

				console.error( 'THREE.GLTFLoader.toTrianglesDrawMode(): Undefined position attribute. Processing not possible.' );
				return geometry;

			}

		} //


		const numberOfTriangles = index.count - 2;
		const newIndices = [];

		if ( drawMode === THREE.TriangleFanDrawMode ) {

			// gl.TRIANGLE_FAN
			for ( let i = 1; i <= numberOfTriangles; i ++ ) {

				newIndices.push( index.getX( 0 ) );
				newIndices.push( index.getX( i ) );
				newIndices.push( index.getX( i + 1 ) );

			}

		} else {

			// gl.TRIANGLE_STRIP
			for ( let i = 0; i < numberOfTriangles; i ++ ) {

				if ( i % 2 === 0 ) {

					newIndices.push( index.getX( i ) );
					newIndices.push( index.getX( i + 1 ) );
					newIndices.push( index.getX( i + 2 ) );

				} else {

					newIndices.push( index.getX( i + 2 ) );
					newIndices.push( index.getX( i + 1 ) );
					newIndices.push( index.getX( i ) );

				}

			}

		}

		if ( newIndices.length / 3 !== numberOfTriangles ) {

			console.error( 'THREE.GLTFLoader.toTrianglesDrawMode(): Unable to generate correct amount of triangles.' );

		} // build final geometry


		const newGeometry = geometry.clone();
		newGeometry.setIndex( newIndices );
		return newGeometry;

	}

	THREE.GLTFLoader = GLTFLoader;

} )();

// This file is part of meshoptimizer library and is distributed under the terms of MIT License.
// Copyright (C) 2016-2026, by Arseny Kapoulkine (arseny.kapoulkine@gmail.com)
var MeshoptDecoder = (function () {
	// Built with clang version 22.1.0-wasi-sdk
	// Built from meshoptimizer 1.3
	var wasm_base =
		'b9H79Tebbbe8Fv9Gbb9Gvuuuuueu9Giuuub9Geueu9Giuuueuixkbeeeddddillviebeoweuecj:Gdkr;Neqo9TW9T9VV95dbH9F9F939H79T9F9J9H229F9Jt9VV7bb8A9TW79O9V9Wt9F9KW9J9V9KW9wWVtW949c919M9MWVbeY9TW79O9V9Wt9F9KW9J9V9KW69U9KW949c919M9MWVbdE9TW79O9V9Wt9F9KW9J9V9KW69U9KW949tWG91W9U9JWbiL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9p9JtblK9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9r919HtbvL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVT949WboY9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVJ9V29VVbrl79IV9Rbwq;X8:kdbk:kYi5ud9:du8Jjjjjbcjq9Rgv8Kjjjjbc9:hodnalTmbcuhoaiRbbgrc;WeGc:Ge9hmbarcsGgwce0mbc9:hoalcufadcd4cbawEgDadfgrcKcaawEgqaraq0Egk6mbaicefhxcj;abad9Uc;WFbGcjdadca0EhmaialfgPar9Rgoadfhsavaoadz:jjjjbgzceVhHcbhOdndninaeaO9nmeaPax9RaD6mdamaeaO9RaOamfgoae6EgAcsfglc9WGhCaAcethXaxaDfhiaOaeaoaeao6E9RhQalcl4cifcd4hLazcjdfaAfhKcbhYabaOad2fg8AhEaHh3incbh5dnawTmbaxaYcd4fRbbh5kcbh8Eazcjdfhqinaih8Fdndndndna5a8Ecet4ciGgoc9:fPdebdkaPa8F9RaA6mrazcjdfa8EaA2fa8FaAz:jjjjb8Aa8FaAfhixdkazcjdfa8EaA2fcbaAz:kjjjb8Aa8FhixekaPa8F9RaL6mva8FaLfhidnaCTmbaPai9RcK6mbaocdtc:q:G:cjbfcj:G:cjbawEhaczhrcbhlinargoc9Wfghaqfhrdndndndndndnaaa8Fahco4fRbbalcoG4ciGcdtfydbPDbedvivvvlvkar9cb83bwar9cb83bbxlkarcbaiRbdai8Xbb9c:c:qj:bw9:9c:q;c1:I1e:d9c:b:c:e1z9:gg9cjjjjjz:dg8J9qE86bbaqaofgrcGfcbaicdfa8J9c8N1:NfghRbbag9cjjjjjw:dg8J9qE86bbarcVfcbaha8J9c8M1:NfghRbbag9cjjjjjl:dg8J9qE86bbarc7fcbaha8J9c8L1:NfghRbbag9cjjjjjd:dg8J9qE86bbarctfcbaha8J9c8K1:NfghRbbag9cjjjjje:dg8J9qE86bbarc91fcbaha8J9c8J1:NfghRbbag9cjjjj;ab:dg8J9qE86bbarc4fcbaha8J9cg1:NfghRbbag9cjjjja:dg8J9qE86bbarc93fcbaha8J9ch1:NfghRbbag9cjjjjz:dgg9qE86bbarc94fcbahag9ca1:NfghRbbai8Xbe9c:c:qj:bw9:9c:q;c1:I1e:d9c:b:c:e1z9:gg9cjjjjjz:dg8J9qE86bbarc95fcbaha8J9c8N1:NfgiRbbag9cjjjjjw:dg8J9qE86bbarc96fcbaia8J9c8M1:NfgiRbbag9cjjjjjl:dg8J9qE86bbarc97fcbaia8J9c8L1:NfgiRbbag9cjjjjjd:dg8J9qE86bbarc98fcbaia8J9c8K1:NfgiRbbag9cjjjjje:dg8J9qE86bbarc99fcbaia8J9c8J1:NfgiRbbag9cjjjj;ab:dg8J9qE86bbarc9:fcbaia8J9cg1:NfgiRbbag9cjjjja:dg8J9qE86bbarcufcbaia8J9ch1:NfgiRbbag9cjjjjz:dgg9qE86bbaiag9ca1:NfhixikaraiRblaiRbbghco4g8Ka8KciSg8KE86bbaqaofgrcGfaiclfa8Kfg8KRbbahcl4ciGg8La8LciSg8LE86bbarcVfa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc7fa8Ka8Lfg8KRbbahciGghahciSghE86bbarctfa8Kahfg8KRbbaiRbeghco4g8La8LciSg8LE86bbarc91fa8Ka8Lfg8KRbbahcl4ciGg8La8LciSg8LE86bbarc4fa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc93fa8Ka8Lfg8KRbbahciGghahciSghE86bbarc94fa8Kahfg8KRbbaiRbdghco4g8La8LciSg8LE86bbarc95fa8Ka8Lfg8KRbbahcl4ciGg8La8LciSg8LE86bbarc96fa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc97fa8Ka8Lfg8KRbbahciGghahciSghE86bbarc98fa8KahfghRbbaiRbigico4g8Ka8KciSg8KE86bbarc99faha8KfghRbbaicl4ciGg8Ka8KciSg8KE86bbarc9:faha8KfghRbbaicd4ciGg8Ka8KciSg8KE86bbarcufaha8KfgrRbbaiciGgiaiciSgiE86bbaraifhixdkaraiRbwaiRbbghcl4g8Ka8KcsSg8KE86bbaqaofgrcGfaicwfa8Kfg8KRbbahcsGghahcsSghE86bbarcVfa8KahfghRbbaiRbeg8Kcl4g8La8LcsSg8LE86bbarc7faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarctfaha8KfghRbbaiRbdg8Kcl4g8La8LcsSg8LE86bbarc91faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc4faha8KfghRbbaiRbig8Kcl4g8La8LcsSg8LE86bbarc93faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc94faha8KfghRbbaiRblg8Kcl4g8La8LcsSg8LE86bbarc95faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc96faha8KfghRbbaiRbvg8Kcl4g8La8LcsSg8LE86bbarc97faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc98faha8KfghRbbaiRbog8Kcl4g8La8LcsSg8LE86bbarc99faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc9:faha8KfghRbbaiRbrgicl4g8Ka8KcsSg8KE86bbarcufaha8KfgrRbbaicsGgiaicsSgiE86bbaraifhixekarai8Pbw83bwarai8Pbb83bbaiczfhikdnaoaC9pmbalcdfhlaoczfhraPai9RcL0mekkaoaC6moaimexokaCmva8FTmvkaqaAfhqa8Ecefg8Ecl9hmbkdndndndnawTmbasaYcd4fRbbgociGPlbedrbkaATmdazaYfh8Fazcjdfhhcbh8EaEhaina8FRbbhraahocbhlinaoahalfRbbgqce4cbaqceG9R7arfgr86bbaoadfhoaAalcefgl9hmbkaacefhaa8Fcefh8FahaAfhha8Ecefg8Ecl9hmbxikkaATmeazaYfhaazcjdfhhcbhoceh8EaKh8FinaEaofhlaa8Vbbhrcbhoinala8FaofRbbcwtahaofRbbgqVc;:FiGce4cbaqceG9R7arfgr87bbaladfhlaQaocefgofmbka8FaXfh8FcdhoaacdfhaahaXfhha8EceGhlcbh8EalmbxdkkaATmbaocl4h8EazaYfRbbhqcwhoa3hlinalRbbaotaqVhqalcefhlaocwfgoca9hmbkcbhhaEh8FaKhainazcjdfahfRbbhrcwhoaahlinalRbbaotarVhralaAfhlaocwfgoca9hmbkara8E94aq7hqcbhoa8Fhlinalaqao486bbalcefhlaocwfgoca9hmbka8Fadfh8FaacefhaahcefghaA9hmbkkaEclfhEa3clfh3aYclfgYad6mbkaza8AaAcufad2fadz:jjjjb8AaAaOfhOaihxaimbkc9:hoxdkcbc99aPax9RakSEhoxekc9:hokavcjqf8Kjjjjbaok:bsesu8Jjjjjbc;ae9Rgv8Kjjjjbc9:hodnalaeci9UgrcHf6mbcuhoaiRbbgwc;WeGc;Ge9hmbawcsGgwce0mbavc;abfcFecjez:kjjjb8Aav9cu83iUav9cu83i8Wav9cu83iyav9cu83iaav9cu83iKav9cu83izav9cu83iwav9cu83ibaialfc9WfhDaicefgiarfhqdndnaeci9pmbaqhexekcmcsawceSEhkcbhxcbhmaqhecbhlcbhoindndnaiRbbgrc;Ve0mbavc;abfaoarcu7gPcl4fcsGcitfgwydlhsawydbhzdndnarcsGgwak9pmbavalaPfcsGcdtfydbaxawEhraxawTgHfhxxekdnaeaD9nmbc9:hoxokdndnawcsSmbcehHamawcetfcWfhrxekaecefhrae8SbbgwcFeGhPdndnawcu9mmbarhexekaecvfheaPcFbGhPcrhwdninar8SbbgHcFbGawtaPVhPaHcu9kmearcefhrawcrfgwc8J9hmbxdkkarcefhekcehHaPce4cbaPceG9R7amfhrkarhmkavc;abfaocitfgwarBdbawasBdlavalcdtfarBdbavc;abfaocefcsGcitfgwazBdbawarBdlaocdfhoaHalfhldnadcd9hmbabar87elabas87edabaz87ebabcofhbxdkabarBdwabasBdlabazBdbabcxfhbxekdnarcpe0mbavalaDarcsGfRbbgwcl4gP9RcsGcdtfydbaxcefgsaPEhravalaw9RcsGcdtfydbasaPTgzfgsawcsGgPEhwaPThPdndnadcd9hmbabaw87elabar87edabax87ebcohHxekabawBdwabarBdlabaxBdbcxhHkavalcdtfaxBdbavc;abfaocitfgOarBdbaOaxBdlavalcefglcsGcdtfarBdbavc;abfaocefcsGcitfgOawBdbaOarBdlavalazfglcsGcdtfawBdbavc;abfaocdfcsGcitfgraxBdbarawBdlaocifhoabaHfhbalaPfhlasaPfhxxekdnaeaD9nmbc9:hoxlkaxcbaeRbbgwEgHarc;:eSgrfhsawcsGhOdndnawcl4gAmbascefhzxekashzavalaA9RcsGcdtfydbhskdndnaOmbazcefhxxekazhxavalaw9RcsGcdtfydbhzkdndnarTmbaecefhrxekaecdfhrae8SbegPcFeGhwdnaPcu9kmbaecofhHawcFbGhwcrhedninar8SbbgPcFbGaetawVhwaPcu9kmearcefhraecrfgec8J9hmbkaHhrxekarcefhrkawce4cbawceG9R7amfgmhHkdndnaAcsSmbarhwxekarcefhwar8SbbgecFeGhPdnaecu9kmbarcvfhsaPcFbGhPcrhedninaw8SbbgrcFbGaetaPVhParcu9kmeawcefhwaecrfgec8J9hmbkashwxekawcefhwkaPce4cbaPceG9R7amfgmhskdndnaOcsSmbawhexekawcefheaw8SbbgrcFeGhPdnarcu9kmbawcvfhzaPcFbGhPcrhrdninae8SbbgwcFbGartaPVhPawcu9kmeaecefhearcrfgrc8J9hmbkazhexekaecefhekaPce4cbaPceG9R7amfgmhzkdndnadcd9hmbabaz87elabas87edabaH87ebcohrxekabazBdwabasBdlabaHBdbcxhrkavc;abfaocitfgwasBdbawaHBdlavalcdtfaHBdbavc;abfaocefcsGcitfgwazBdbawasBdlavalcefglcsGcdtfasBdbavc;abfaocdfcsGcitfgwaHBdbawazBdlavalaATaAcsSVfglcsGcdtfazBdbalaOTaOcsSVfhlaocifhoabarfhbkaocsGhoalcsGhlaicefgiaq6mbkkcbc99aeaDSEhokavc;aef8Kjjjjbaok:clevu8Jjjjjbcz9Rhvdnalaecvf9pmbc9:skdnaiRbbc;:eGc;qeSmbcuskav9cb83iwaicefhoaialfc98fhrdnaeTmbdnadcdSmbcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcdtfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgiBdbalaiBdbawcefgwae9hmbxdkkcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcetfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgi87ebalaiBdbawcefgwae9hmbkkcbc99aoarSEk:Lvoeue99dud99eud99dndnadcl9hmbaeTmeindndnabcdfgd8Sbb:Yab8Sbbgi:Ygl:l:tabcefgv8Sbbgo:Ygr:l:tgwJbb;:9cawawNJbbbbawawJbbbb9GgDEgq:mgkaqaicb9iEalMgwawNakaqaocb9iEarMgqaqNMM:r:vglNJbbbZJbbb:;aDEMgr:lJbbb9p9DTmbar:Ohixekcjjjj94hikadai86bbdndnaqalNJbbbZJbbb:;aqJbbbb9GEMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkavad86bbdndnawalNJbbbZJbbb:;awJbbbb9GEMgw:lJbbb9p9DTmbaw:Ohdxekcjjjj94hdkabad86bbabclfhbaecufgembxdkkaeTmbindndnabclfgd8Ueb:Yab8Uebgi:Ygl:l:tabcdfgv8Uebgo:Ygr:l:tgwJb;:FSawawNJbbbbawawJbbbb9GgDEgq:mgkaqaicb9iEalMgwawNakaqaocb9iEarMgqaqNMM:r:vglNJbbbZJbbb:;aDEMgr:lJbbb9p9DTmbar:Ohixekcjjjj94hikadai87ebdndnaqalNJbbbZJbbb:;aqJbbbb9GEMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkavad87ebdndnawalNJbbbZJbbb:;awJbbbb9GEMgw:lJbbb9p9DTmbaw:Ohdxekcjjjj94hdkabad87ebabcwfhbaecufgembkkk:4ioiue99dud99dud99dnaeTmbcbhiabhlindndnal8Uebgv:YgoJ:ji:1Salcof8UebgrciVgw:Y:vgDNJbbbZJbbb:;avcu9kEMgq:lJbbb9p9DTmbaq:Ohkxekcjjjj94hkkalclf8Uebhvalcdf8UebhxalarcefciGcetfak87ebdndnax:YgqaDNJbbbZJbbb:;axcu9kEMgm:lJbbb9p9DTmbam:Ohxxekcjjjj94hxkabaiarciGgkfcd7cetfax87ebdndnav:YgmaDNJbbbZJbbb:;avcu9kEMgP:lJbbb9p9DTmbaP:Ohvxekcjjjj94hvkalarcufciGcetfav87ebdndnawaw2:ZgPaPMaoaoN:taqaqN:tamamN:tgoJbbbbaoJbbbb9GE:raDNJbbbZMgD:lJbbb9p9DTmbaD:Ohrxekcjjjj94hrkalakcetfar87ebalcwfhlaiclfhiaecufgembkkk9mbdnadcd4ae2gdTmbinababydbgecwtcw91:Yaece91cjjj98Gcjjj;8if::NUdbabclfhbadcufgdmbkkk:Tvirud99eudndnadcl9hmbaeTmeindndnabRbbgiabcefgl8Sbbgvabcdfgo8Sbbgrf9R:YJbbuJabcifgwRbbgdce4adVgDcd4aDVgDcl4aDVgD:Z:vgqNJbbbZMgk:lJbbb9p9DTmbak:Ohxxekcjjjj94hxkaoax86bbdndnaraif:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohoxekcjjjj94hokalao86bbdndnavaifar9R:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohixekcjjjj94hikabai86bbdndnaDadcetGadceGV:ZaqNJbbbZMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkawad86bbabclfhbaecufgembxdkkaeTmbindndnab8Vebgiabcdfgl8Uebgvabclfgo8Uebgrf9R:YJbFu9habcofgw8Vebgdce4adVgDcd4aDVgDcl4aDVgDcw4aDVgD:Z:vgqNJbbbZMgk:lJbbb9p9DTmbak:Ohxxekcjjjj94hxkaoax87ebdndnaraif:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohoxekcjjjj94hokalao87ebdndnavaifar9R:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohixekcjjjj94hikabai87ebdndnaDadcetGadceGV:ZaqNJbbbZMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkawad87ebabcwfhbaecufgembkkk9teiucbcbyd:K:G:cjbgeabcifc98GfgbBd:K:G:cjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaik;LeeeudndnaeabVciGTmbabhixekdndnadcz9pmbabhixekabhiinaiaeydbBdbaiclfaeclfydbBdbaicwfaecwfydbBdbaicxfaecxfydbBdbaeczfheaiczfhiadc9Wfgdcs0mbkkadcl6mbinaiaeydbBdbaeclfheaiclfhiadc98fgdci0mbkkdnadTmbinaiaeRbb86bbaicefhiaecefheadcufgdmbkkabk;aeedudndnabciGTmbabhixekaecFeGc:b:c:ew2hldndnadcz9pmbabhixekabhiinaialBdbaicxfalBdbaicwfalBdbaiclfalBdbaiczfhiadc9Wfgdcs0mbkkadcl6mbinaialBdbaiclfhiadc98fgdci0mbkkdnadTmbinaiae86bbaicefhiadcufgdmbkkabkk83dbcj:Gdk8Kbbbbdbbblbbbwbbbbbbbebbbdbbblbbbwbbbbc:K:Gdkl8W:qbb'; // embed! base
	var wasm_simd =
		'b9H79TebbbeKl9Gbb9Gvuuuuueu9Giuuub9Geueuixkbbebeeddddilve9Weeeviebeoweuecj:Gdkr;Neqo9TW9T9VV95dbH9F9F939H79T9F9J9H229F9Jt9VV7bb8A9TW79O9V9Wt9F9KW9J9V9KW9wWVtW949c919M9MWVbdY9TW79O9V9Wt9F9KW9J9V9KW69U9KW949c919M9MWVblE9TW79O9V9Wt9F9KW9J9V9KW69U9KW949tWG91W9U9JWbvL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9p9JtboK9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9r919HtbrL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVT949WbwY9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVJ9V29VVbDl79IV9Rbqq:I9Dklbzik94evu8Jjjjjbcz9Rhbcbheincbhdcbhiinabcwfadfaicjuaead4ceGglE86bbaialfhiadcefgdcw9hmbkaeai86b:q:W:cjbaecitab8Piw83i:q:G:cjbaecefgecjd9hmbkk:SBlEud97dur978Jjjjjbcj;kb9Rgv8Kjjjjbc9:hodnalTmbcuhoaiRbbgrc;WeGc:Ge9hmbarcsGgwce0mbc9:hoalcufadcd4cbawEgDadfgrcKcaawEgqaraq0Egk6mbaialfgxar9RhodnadTgmmbavaoad;8qbbkaicefhPcj;abad9Uc;WFbGcjdadca0EhsdndndnadTmbaoadfhzcbhHinaeaH9nmdaxaP9RaD6miabaHad2fgOavcjdfasaeaH9RaHasfae6EgAaAcsfgoc9WGgCSEhXaPaDfhQaocl4cifcd4hLavcj;cbfaCcetfhKavcj;cbfaCci2fhYavcj;cbfaCfh8AcbhEaoc;ab6h3incbh5dnawTmbaPaEcd4fRbbh5kcbh8Eavcj;cbfh8Findndndndna5a8Ecet4ciGgoc9:fPdebdkaxaQ9RaC6mwdnaCTmbavcj;cbfa8EaC2faQaC;8qbbkaQaAfhQxdkaCTmeavcj;cbfa8EaC2fcbaC;8kbxekaxaQ9RaL6moaoclVcbawEhraQaLfhocbhidna3mbaxao9Rc;Gb6mbcbhlina8FalfhidndndndndndnaQalco4fRbbgqciGarfPDbedibledibkaipxbbbbbbbbbbbbbbbbpklbxlkaiaopbblaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLgacdp:meaapmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9oghpxiiiiiiiiiiiiiiiip8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbagRb:q:W:cjbggpsaap5e9cjF;8;4;W;G;ab9:9cU1:Ng8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spklbagaoclffa8JRb:q:W:cjbfhoxikaiaopbbwaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLpxssssssssssssssssp9oghpxssssssssssssssssp8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbagRb:q:W:cjbggpsaap5e9cjF;8;4;W;G;ab9:9cU1:Ng8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spklbagaocwffa8JRb:q:W:cjbfhoxdkaiaopbbbpklbaoczfhoxekaiaopbbdaoRbbggcitpbi:q:G:cjbagRb:q:W:cjbggpsaoRbeg8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbagaocdffa8JRb:q:W:cjbfhokdndndndndndnaqcd4ciGarfPDbedibledibkaiczfpxbbbbbbbbbbbbbbbbpklbxlkaiczfaopbblaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLgacdp:meaapmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9oghpxiiiiiiiiiiiiiiiip8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbagRb:q:W:cjbggpsaap5e9cjF;8;4;W;G;ab9:9cU1:Ng8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spklbagaoclffa8JRb:q:W:cjbfhoxikaiczfaopbbwaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLpxssssssssssssssssp9oghpxssssssssssssssssp8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbagRb:q:W:cjbggpsaap5e9cjF;8;4;W;G;ab9:9cU1:Ng8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spklbagaocwffa8JRb:q:W:cjbfhoxdkaiczfaopbbbpklbaoczfhoxekaiczfaopbbdaoRbbggcitpbi:q:G:cjbagRb:q:W:cjbggpsaoRbeg8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbagaocdffa8JRb:q:W:cjbfhokdndndndndndnaqcl4ciGarfPDbedibledibkaicafpxbbbbbbbbbbbbbbbbpklbxlkaicafaopbblaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLgacdp:meaapmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9oghpxiiiiiiiiiiiiiiiip8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbagRb:q:W:cjbggpsaap5e9cjF;8;4;W;G;ab9:9cU1:Ng8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spklbagaoclffa8JRb:q:W:cjbfhoxikaicafaopbbwaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLpxssssssssssssssssp9oghpxssssssssssssssssp8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbagRb:q:W:cjbggpsaap5e9cjF;8;4;W;G;ab9:9cU1:Ng8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spklbagaocwffa8JRb:q:W:cjbfhoxdkaicafaopbbbpklbaoczfhoxekaicafaopbbdaoRbbggcitpbi:q:G:cjbagRb:q:W:cjbggpsaoRbeg8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbagaocdffa8JRb:q:W:cjbfhokdndndndndndnaqco4arfPDbedibledibkaic8Wfpxbbbbbbbbbbbbbbbbpklbxlkaic8Wfaopbblaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLgacdp:meaapmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9oghpxiiiiiiiiiiiiiiiip8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Ngicitpbi:q:G:cjbaiRb:q:W:cjbgipsaap5e9cjF;8;4;W;G;ab9:9cU1:Ngqcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spklbaiaoclffaqRb:q:W:cjbfhoxikaic8Wfaopbbwaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLpxssssssssssssssssp9oghpxssssssssssssssssp8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Ngicitpbi:q:G:cjbaiRb:q:W:cjbgipsaap5e9cjF;8;4;W;G;ab9:9cU1:Ngqcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spklbaiaocwffaqRb:q:W:cjbfhoxdkaic8Wfaopbbbpklbaoczfhoxekaic8WfaopbbdaoRbbgicitpbi:q:G:cjbaiRb:q:W:cjbgipsaoRbegqcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbaiaocdffaqRb:q:W:cjbfhokalc;abfhialcjefaC0meaihlaxao9Rc;Fb0mbkkdnaiaC9pmbaici4hlinaxao9RcK6mwa8FaifhqdndndndndndnaQaico4fRbbalcoG4ciGarfPDbedibledibkaqpxbbbbbbbbbbbbbbbbpkbbxlkaqaopbblaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLgacdp:meaapmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9oghpxiiiiiiiiiiiiiiiip8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbagRb:q:W:cjbggpsaap5e9cjF;8;4;W;G;ab9:9cU1:Ng8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spkbbagaoclffa8JRb:q:W:cjbfhoxikaqaopbbwaopbbbgaclp:meaapmbzeHdOiAlCvXoQrLpxssssssssssssssssp9oghpxssssssssssssssssp8Jgap5b9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbagRb:q:W:cjbggpsaap5e9cjF;8;4;W;G;ab9:9cU1:Ng8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPahaap9spkbbagaocwffa8JRb:q:W:cjbfhoxdkaqaopbbbpkbbaoczfhoxekaqaopbbdaoRbbggcitpbi:q:G:cjbagRb:q:W:cjbggpsaoRbeg8Jcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpkbbagaocdffa8JRb:q:W:cjbfhokalcdfhlaiczfgiaC6mbkkaohQaoTmoka8FaCfh8Fa8Ecefg8Ecl9hmbkdndndndnawTmbazaEcd4fRbbglciGPlbedwbkaCTmdaXaEfhlavaEfpbdbh8Kcbhoinalavcj;cbfaofpblbg8La8Aaofpblbg8MpmbzeHdOiAlCvXoQrLg8NaKaofpblbgyaYaofpblbg8PpmbzeHdOiAlCvXoQrLgIpmbezHdiOAlvCXorQLgacep9Taapxeeeeeeeeeeeeeeeeghp9op9Hp9rgaa8Kp9Ug8Kp9Abbbaladfgla8Kaaaapmlvorlvorlvorlvorp9Ug8Kp9Abbbaladfgla8KaaaapmwDqkwDqkwDqkwDqkp9Ug8Kp9Abbbaladfgla8KaaaapmxmPsxmPsxmPsxmPsp9Ug8Kp9Abbbaladfgla8Ka8NaIpmwDKYqk8AExm35Ps8E8Fgacep9Taaahp9op9Hp9rgap9Ug8Kp9Abbbaladfgla8Kaaaapmlvorlvorlvorlvorp9Ug8Kp9Abbbaladfgla8KaaaapmwDqkwDqkwDqkwDqkp9Ug8Kp9Abbbaladfgla8KaaaapmxmPsxmPsxmPsxmPsp9Ug8Kp9Abbbaladfgla8Ka8La8MpmwKDYq8AkEx3m5P8Es8Fg8Laya8PpmwKDYq8AkEx3m5P8Es8Fg8MpmbezHdiOAlvCXorQLgacep9Taaahp9op9Hp9rgap9Ug8Kp9Abbbaladfgla8Kaaaapmlvorlvorlvorlvorp9Ug8Kp9Abbbaladfgla8KaaaapmwDqkwDqkwDqkwDqkp9Ug8Kp9Abbbaladfgla8KaaaapmxmPsxmPsxmPsxmPsp9Ug8Kp9Abbbaladfgla8Ka8La8MpmwDKYqk8AExm35Ps8E8Fgacep9Taaahp9op9Hp9rgap9Ughp9Abbbaladfglahaaaapmlvorlvorlvorlvorp9Ughp9AbbbaladfglahaaaapmwDqkwDqkwDqkwDqkp9Ughp9AbbbaladfglahaaaapmxmPsxmPsxmPsxmPsp9Ug8Kp9AbbbaladfhlaoczfgoaC6mbxikkaCTmeaXaEfhlavaEfpbdbh8Kcbhoinalavcj;cbfaofpblbg8La8Aaofpblbg8MpmbzeHdOiAlCvXoQrLg8NaKaofpblbgyaYaofpblbg8PpmbzeHdOiAlCvXoQrLgIpmbezHdiOAlvCXorQLgacep:neaapxebebebebebebebebghp9op:bep9rgaa8Kp:oeg8Kp9Abbbaladfgla8Kaaaapmlvorlvorlvorlvorp:oeg8Kp9Abbbaladfgla8KaaaapmwDqkwDqkwDqkwDqkp:oeg8Kp9Abbbaladfgla8KaaaapmxmPsxmPsxmPsxmPsp:oeg8Kp9Abbbaladfgla8Ka8NaIpmwDKYqk8AExm35Ps8E8Fgacep:neaaahp9op:bep9rgap:oeg8Kp9Abbbaladfgla8Kaaaapmlvorlvorlvorlvorp:oeg8Kp9Abbbaladfgla8KaaaapmwDqkwDqkwDqkwDqkp:oeg8Kp9Abbbaladfgla8KaaaapmxmPsxmPsxmPsxmPsp:oeg8Kp9Abbbaladfgla8Ka8La8MpmwKDYq8AkEx3m5P8Es8Fg8Laya8PpmwKDYq8AkEx3m5P8Es8Fg8MpmbezHdiOAlvCXorQLgacep:neaaahp9op:bep9rgap:oeg8Kp9Abbbaladfgla8Kaaaapmlvorlvorlvorlvorp:oeg8Kp9Abbbaladfgla8KaaaapmwDqkwDqkwDqkwDqkp:oeg8Kp9Abbbaladfgla8KaaaapmxmPsxmPsxmPsxmPsp:oeg8Kp9Abbbaladfgla8Ka8La8MpmwDKYqk8AExm35Ps8E8Fgacep:neaaahp9op:bep9rgap:oeghp9Abbbaladfglahaaaapmlvorlvorlvorlvorp:oeghp9AbbbaladfglahaaaapmwDqkwDqkwDqkwDqkp:oeghp9AbbbaladfglahaaaapmxmPsxmPsxmPsxmPsp:oeg8Kp9AbbbaladfhlaoczfgoaC6mbxdkkaCTmbaXaEfhrcbhocbalcl4gl9Rc8FGhiavaEfpbdbhhinaravcj;cbfaofpblbg8Ka8Aaofpblbg8LpmbzeHdOiAlCvXoQrLg8MaKaofpblbg8NaYaofpblbgypmbzeHdOiAlCvXoQrLg8PpmbezHdiOAlvCXorQLgaaip:Reaaalp:Tep9qgaahp9rghp9Abbbaradfgrahaaaapmlvorlvorlvorlvorp9rghp9AbbbaradfgrahaaaapmwDqkwDqkwDqkwDqkp9rghp9AbbbaradfgrahaaaapmxmPsxmPsxmPsxmPsp9rghp9Abbbaradfgraha8Ma8PpmwDKYqk8AExm35Ps8E8Fgaaip:Reaaalp:Tep9qgap9rghp9Abbbaradfgrahaaaapmlvorlvorlvorlvorp9rghp9AbbbaradfgrahaaaapmwDqkwDqkwDqkwDqkp9rghp9AbbbaradfgrahaaaapmxmPsxmPsxmPsxmPsp9rghp9Abbbaradfgraha8Ka8LpmwKDYq8AkEx3m5P8Es8Fg8Ka8NaypmwKDYq8AkEx3m5P8Es8Fg8LpmbezHdiOAlvCXorQLgaaip:Reaaalp:Tep9qgap9rghp9Abbbaradfgrahaaaapmlvorlvorlvorlvorp9rghp9AbbbaradfgrahaaaapmwDqkwDqkwDqkwDqkp9rghp9AbbbaradfgrahaaaapmxmPsxmPsxmPsxmPsp9rghp9Abbbaradfgraha8Ka8LpmwDKYqk8AExm35Ps8E8Fgaaip:Reaaalp:Tep9qgap9rghp9Abbbaradfgrahaaaapmlvorlvorlvorlvorp9rghp9AbbbaradfgrahaaaapmwDqkwDqkwDqkwDqkp9rghp9AbbbaradfgrahaaaapmxmPsxmPsxmPsxmPsp9rghp9AbbbaradfhraoczfgoaC6mbkkaEclfgEad6mbkdnaXavcjdf9hmbaAad2goTmbaOavcjdfao;8qbbkdnammbavaXaAcufad2fad;8qbbkaAaHfhHc9:hoaQhPaQmbxlkkaeTmbaDalfhrcbhocuhlinaralaD9RglfaD6mdasaeao9Raoasfae6Eaofgoae6mbkaial9RhPkcbc99axaP9RakSEhoxekc9:hokavcj;kbf8Kjjjjbaokwbz:bjjjbkpPesu8Jjjjjbc;ae9Rgv8Kjjjjbc9:hodnalaeci9UgrcHf6mbcuhoaiRbbgwc;WeGc;Ge9hmbawcsGgwce0mbavc;abfcFecje;8kbav9cu83iUav9cu83i8Wav9cu83iyav9cu83iaav9cu83iKav9cu83izav9cu83iwav9cu83ibaialfc9WfhDaicefgiarfhqdndnaeci9pmbaqhexekcmcsawceSEhkcbhxcbhmaqhecbhlcbhoindndnaiRbbgrc;Ve0mbavc;abfaoarcu7gPcl4fcsGcitfgwydlhsawydbhzdndnarcsGgwak9pmbavalaPfcsGcdtfydbaxawEhraxawTgHfhxxekdnaeaD9nmbc9:hoxokdndnawcsSmbcehHamawcetfcWfhrxekaecefhrae8SbbgwcFeGhPdndnawcu9mmbarhexekaecvfheaPcFbGhPcrhwdninar8SbbgHcFbGawtaPVhPaHcu9kmearcefhrawcrfgwc8J9hmbxdkkarcefhekcehHaPce4cbaPceG9R7amfhrkarhmkavc;abfaocitfgwarBdbawasBdlavalcdtfarBdbavc;abfaocefcsGcitfgwazBdbawarBdlaocdfhoaHalfhldnadcd9hmbabar87elabas87edabaz87ebabcofhbxdkabarBdwabasBdlabazBdbabcxfhbxekdnarcpe0mbavalaDarcsGfRbbgwcl4gP9RcsGcdtfydbaxcefgsaPEhravalaw9RcsGcdtfydbasaPTgzfgsawcsGgPEhwaPThPdndnadcd9hmbabaw87elabar87edabax87ebcohHxekabawBdwabarBdlabaxBdbcxhHkavalcdtfaxBdbavc;abfaocitfgOarBdbaOaxBdlavalcefglcsGcdtfarBdbavc;abfaocefcsGcitfgOawBdbaOarBdlavalazfglcsGcdtfawBdbavc;abfaocdfcsGcitfgraxBdbarawBdlaocifhoabaHfhbalaPfhlasaPfhxxekdnaeaD9nmbc9:hoxlkaxcbaeRbbgwEgHarc;:eSgrfhsawcsGhOdndnawcl4gAmbascefhzxekashzavalaA9RcsGcdtfydbhskdndnaOmbazcefhxxekazhxavalaw9RcsGcdtfydbhzkdndnarTmbaecefhrxekaecdfhrae8SbegPcFeGhwdnaPcu9kmbaecofhHawcFbGhwcrhedninar8SbbgPcFbGaetawVhwaPcu9kmearcefhraecrfgec8J9hmbkaHhrxekarcefhrkawce4cbawceG9R7amfgmhHkdndnaAcsSmbarhwxekarcefhwar8SbbgecFeGhPdnaecu9kmbarcvfhsaPcFbGhPcrhedninaw8SbbgrcFbGaetaPVhParcu9kmeawcefhwaecrfgec8J9hmbkashwxekawcefhwkaPce4cbaPceG9R7amfgmhskdndnaOcsSmbawhexekawcefheaw8SbbgrcFeGhPdnarcu9kmbawcvfhzaPcFbGhPcrhrdninae8SbbgwcFbGartaPVhPawcu9kmeaecefhearcrfgrc8J9hmbkazhexekaecefhekaPce4cbaPceG9R7amfgmhzkdndnadcd9hmbabaz87elabas87edabaH87ebcohrxekabazBdwabasBdlabaHBdbcxhrkavc;abfaocitfgwasBdbawaHBdlavalcdtfaHBdbavc;abfaocefcsGcitfgwazBdbawasBdlavalcefglcsGcdtfasBdbavc;abfaocdfcsGcitfgwaHBdbawazBdlavalaATaAcsSVfglcsGcdtfazBdbalaOTaOcsSVfhlaocifhoabarfhbkaocsGhoalcsGhlaicefgiaq6mbkkcbc99aeaDSEhokavc;aef8Kjjjjbaok:clevu8Jjjjjbcz9Rhvdnalaecvf9pmbc9:skdnaiRbbc;:eGc;qeSmbcuskav9cb83iwaicefhoaialfc98fhrdnaeTmbdnadcdSmbcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcdtfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgiBdbalaiBdbawcefgwae9hmbxdkkcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcetfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgi87ebalaiBdbawcefgwae9hmbkkcbc99aoarSEk;Toio97eue97aec98Ghedndnadcl9hmbaeTmecbhdinababpbbbgicKp:RecKp:Sep;6eglaicwp:RecKp:Sep;6ealp;Geaiczp:RecKp:Sep;6egvp;Gep;Kep;Legopxbbbbbbbbbbbbbbbbp:2egralpxbbbjbbbjbbbjbbbjgwp9op9rp;Keglpxbb;:9cbb;:9cbb;:9cbb;:9calalp;Meaoaop;Meavaravawp9op9rp;Keglalp;Mep;Kep;Kep;Jep;Negvp;Mepxbbn0bbn0bbn0bbn0grp;KepxFbbbFbbbFbbbFbbbp9oaipxbbbFbbbFbbbFbbbFp9op9qalavp;Mearp;Kecwp:RepxbFbbbFbbbFbbbFbbp9op9qaoavp;Mearp;Keczp:RepxbbFbbbFbbbFbbbFbp9op9qpkbbabczfhbadclfgdae6mbxdkkaeTmbcbhdinabczfgDaDpbbbgipxbbbbbbFFbbbbbbFFgwp9oabpbbbgoaipmbediwDqkzHOAKY8AEgvczp:Reczp:Sep;6eglaoaipmlvorxmPsCXQL358E8FpxFubbFubbFubbFubbp9op;6eavczp:Sep;6egvp;Gealp;Gep;Kep;Legipxbbbbbbbbbbbbbbbbp:2egralpxbbbjbbbjbbbjbbbjgqp9op9rp;Keglpxb;:FSb;:FSb;:FSb;:FSalalp;Meaiaip;Meavaravaqp9op9rp;Keglalp;Mep;Kep;Kep;Jep;Negvp;Mepxbbn0bbn0bbn0bbn0grp;KepxFFbbFFbbFFbbFFbbp9oaiavp;Mearp;Keczp:Rep9qgialavp;Mearp;KepxFFbbFFbbFFbbFFbbp9oglpmwDKYqk8AExm35Ps8E8Fp9qpkbbabaoawp9oaialpmbezHdiOAlvCXorQLp9qpkbbabcafhbadclfgdae6mbkkk;2ileue97euo97dnaec98GgiTmbcbheinabcKfpx:ji:1S:ji:1S:ji:1S:ji:1SabpbbbglabczfgvpbbbgopmlvorxmPsCXQL358E8Fgrczp:Segwpxibbbibbbibbbibbbp9qp;6egDp;NegqaDaDp;MegDaDp;KealaopmbediwDqkzHOAKY8AEgDczp:Reczp:Sep;6eglalp;MeaDczp:Sep;6egoaop;Mearczp:Reczp:Sep;6egrarp;Mep;Kep;Kep;Lepxbbbbbbbbbbbbbbbbp:4ep;Jep;Mepxbbn0bbn0bbn0bbn0gDp;KepxFFbbFFbbFFbbFFbbgkp9oaqaop;MeaDp;Keczp:Rep9qgoaqalp;MeaDp;Keakp9oaqarp;MeaDp;Keczp:Rep9qgDpmwDKYqk8AExm35Ps8E8Fglp5eawclp:RegqpEi:T:j83ibavalp5baqpEd:T:j83ibabcwfaoaDpmbezHdiOAlvCXorQLgDp5eaqpEe:T:j83ibabaDp5baqpEb:T:j83ibabcafhbaeclfgeai6mbkkkuee97dnadcd4ae2c98GgeTmbcbhdinababpbbbgicwp:Recwp:Sep;6eaicep:SepxbbjFbbjFbbjFbbjFp9opxbbjZbbjZbbjZbbjZp:Uep;Mepkbbabczfhbadclfgdae6mbkkk:Sodw97euaec98Ghedndnadcl9hmbaeTmecbhdinabpxbbuJbbuJbbuJbbuJabpbbbgicKp:TeglaicYp:Tep9qgvcdp:Teavp9qgvclp:Teavp9qgop;6ep;Negvaicwp:RecKp:SegraipxFbbbFbbbFbbbFbbbgwp9ogDp:Uep;6ep;Mepxbbn0bbn0bbn0bbn0gqp;Kecwp:RepxbFbbbFbbbFbbbFbbp9oavaDarp:Xeaiczp:RecKp:Segip:Uep;6ep;Meaqp;Keawp9op9qavaDaraip:Uep:Xep;6ep;Meaqp;Keczp:RepxbbFbbbFbbbFbbbFbp9op9qavaoalcep:Rep9oalpxebbbebbbebbbebbbp9op9qp;6ep;Meaqp;KecKp:Rep9qpkbbabczfhbadclfgdae6mbxdkkaeTmbcbhdinabczfgkpxbFu9hbFu9hbFu9hbFu9habpbbbglakpbbbgrpmlvorxmPsCXQL358E8Fgvczp:TegqavcHp:Tep9qgicdp:Teaip9qgiclp:Teaip9qgicwp:Teaip9qgop;6ep;NegialarpmbediwDqkzHOAKY8AEgDpxFFbbFFbbFFbbFFbbglp9ograDczp:Segwp:Ueavczp:Reczp:SegDp:Xep;6ep;Mepxbbn0bbn0bbn0bbn0gvp;Kealp9oaiarawaDp:Uep:Xep;6ep;Meavp;Keczp:Rep9qgwaiaoaqcep:Rep9oaqpxebbbebbbebbbebbbp9op9qp;6ep;Meavp;Keczp:ReaiaDarp:Uep;6ep;Meavp;Kealp9op9qgipmwDKYqk8AExm35Ps8E8FpkbbabawaipmbezHdiOAlvCXorQLpkbbabcafhbadclfgdae6mbkkk9teiucbcbydj:G:cjbgeabcifc98GfgbBdj:G:cjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaikkxebcj:Gdklz:zbb'; // embed! simd

	var detector = new Uint8Array([
		0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 3, 2, 0, 0, 5, 3, 1, 0, 1, 12, 1, 0, 10, 22, 2, 12, 0, 65, 0, 65, 0, 65, 0, 252, 10, 0, 0,
		11, 7, 0, 65, 0, 253, 15, 26, 11,
	]);
	var wasmpack = new Uint8Array([
		32, 0, 65, 2, 1, 106, 34, 33, 3, 128, 11, 4, 13, 64, 6, 253, 10, 7, 15, 116, 127, 5, 8, 12, 40, 16, 19, 54, 20, 9, 27, 255, 113, 17, 42, 67,
		24, 23, 146, 148, 18, 14, 22, 45, 70, 69, 56, 114, 101, 21, 25, 63, 75, 136, 108, 28, 118, 29, 73, 115,
	]);

	if (typeof WebAssembly !== 'object') {
		return {
			supported: false,
		};
	}

	var wasm = WebAssembly.validate(detector) ? unpack(wasm_simd) : unpack(wasm_base);

	var instance;

	var ready = WebAssembly.instantiate(wasm, {}).then(function (result) {
		instance = result.instance;
		instance.exports.__wasm_call_ctors();
	});

	function unpack(data) {
		var result = new Uint8Array(data.length);
		for (var i = 0; i < data.length; ++i) {
			var ch = data.charCodeAt(i);
			result[i] = ch > 96 ? ch - 97 : ch > 64 ? ch - 39 : ch + 4;
		}
		var write = 0;
		for (var i = 0; i < data.length; ++i) {
			result[write++] = result[i] < 60 ? wasmpack[result[i]] : (result[i] - 60) * 64 + result[++i];
		}
		return result.buffer.slice(0, write);
	}

	function decode(instance, fun, target, count, size, source, filter) {
		var sbrk = instance.exports.sbrk;
		var count4 = (count + 3) & ~3;
		var tp = sbrk(count4 * size);
		var sp = sbrk(source.length);
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(source, sp);
		var res = fun(tp, count, size, sp, source.length);
		if (res == 0 && filter) {
			filter(tp, count4, size);
		}
		target.set(heap.subarray(tp, tp + count * size));
		sbrk(tp - sbrk(0));
		if (res != 0) {
			throw new Error('Malformed buffer data: ' + res);
		}
	}

	var filters = {
		NONE: '',
		OCTAHEDRAL: 'meshopt_decodeFilterOct',
		QUATERNION: 'meshopt_decodeFilterQuat',
		EXPONENTIAL: 'meshopt_decodeFilterExp',
		COLOR: 'meshopt_decodeFilterColor',
	};

	var decoders = {
		ATTRIBUTES: 'meshopt_decodeVertexBuffer',
		TRIANGLES: 'meshopt_decodeIndexBuffer',
		INDICES: 'meshopt_decodeIndexSequence',
	};

	var workers = [];
	var requestId = 0;

	function createWorker(url) {
		var worker = {
			object: new Worker(url),
			pending: 0,
			requests: {},
		};

		worker.object.onmessage = function (event) {
			var data = event.data;

			worker.pending -= data.count;
			worker.requests[data.id][data.action](data.value);
			delete worker.requests[data.id];
		};

		return worker;
	}

	function initWorkers(count) {
		var source =
			'self.ready = WebAssembly.instantiate(new Uint8Array([' +
			new Uint8Array(wasm) +
			']), {})' +
			'.then(function(result) { result.instance.exports.__wasm_call_ctors(); return result.instance; });' +
			'self.onmessage = ' +
			workerProcess.name +
			';' +
			decode.toString() +
			workerProcess.toString();

		var blob = new Blob([source], { type: 'text/javascript' });
		var url = URL.createObjectURL(blob);

		for (var i = workers.length; i < count; ++i) {
			workers[i] = createWorker(url);
		}

		for (var i = count; i < workers.length; ++i) {
			workers[i].object.postMessage({});
		}

		workers.length = count;

		URL.revokeObjectURL(url);
	}

	function decodeWorker(count, size, source, mode, filter) {
		var worker = workers[0];

		for (var i = 1; i < workers.length; ++i) {
			if (workers[i].pending < worker.pending) {
				worker = workers[i];
			}
		}

		return new Promise(function (resolve, reject) {
			var data = new Uint8Array(source);
			var id = ++requestId;

			worker.pending += count;
			worker.requests[id] = { resolve: resolve, reject: reject };
			worker.object.postMessage({ id: id, count: count, size: size, source: data, mode: mode, filter: filter }, [data.buffer]);
		});
	}

	function workerProcess(event) {
		var data = event.data;
		self.ready.then(function (instance) {
			if (!data.id) {
				return self.close();
			}
			try {
				var target = new Uint8Array(data.count * data.size);
				decode(instance, instance.exports[data.mode], target, data.count, data.size, data.source, instance.exports[data.filter]);
				self.postMessage({ id: data.id, count: data.count, action: 'resolve', value: target }, [target.buffer]);
			} catch (error) {
				self.postMessage({ id: data.id, count: data.count, action: 'reject', value: error });
			}
		});
	}

	return {
		ready: ready,
		supported: true,
		useWorkers: function (count) {
			initWorkers(count);
		},
		decodeVertexBuffer: function (target, count, size, source, filter) {
			decode(instance, instance.exports.meshopt_decodeVertexBuffer, target, count, size, source, instance.exports[filters[filter]]);
		},
		decodeIndexBuffer: function (target, count, size, source) {
			decode(instance, instance.exports.meshopt_decodeIndexBuffer, target, count, size, source);
		},
		decodeIndexSequence: function (target, count, size, source) {
			decode(instance, instance.exports.meshopt_decodeIndexSequence, target, count, size, source);
		},
		decodeGltfBuffer: function (target, count, size, source, mode, filter) {
			decode(instance, instance.exports[decoders[mode]], target, count, size, source, instance.exports[filters[filter]]);
		},
		decodeGltfBufferAsync: function (count, size, source, mode, filter) {
			if (workers.length > 0) {
				return decodeWorker(count, size, source, decoders[mode], filters[filter]);
			}

			return ready.then(function () {
				var target = new Uint8Array(count * size);
				decode(instance, instance.exports[decoders[mode]], target, count, size, source, instance.exports[filters[filter]]);
				return target;
			});
		},
	};
})();

if (typeof exports === 'object' && typeof module === 'object') module.exports = MeshoptDecoder;
else if (typeof define === 'function' && define['amd']) define([], function () { return MeshoptDecoder; });
else if (typeof exports === 'object') exports['MeshoptDecoder'] = MeshoptDecoder;
else (typeof self !== 'undefined' ? self : this).MeshoptDecoder = MeshoptDecoder;

/* The GLBs use standard glTF quantized attributes. Three r128's CPU attribute
 * readers predate normalized integer positions/weights; expand those once when
 * a template loads so bounds, picking and skinning agree with its GPU rendering.
 */
(function (window) {
  'use strict';
  var T = window.THREE, poseGeometries = new WeakMap(), poseMaterials = new WeakMap(), hiddenAtRest = new WeakSet();

  function decoded(attribute) {
    if (!attribute || !attribute.normalized) return attribute;
    var interleaved = attribute.isInterleavedBufferAttribute;
    var array = interleaved ? attribute.data.array : attribute.array, divisor, signed = false;
    if (array instanceof Int16Array) { divisor = 32767; signed = true; }
    else if (array instanceof Uint16Array) divisor = 65535;
    else if (array instanceof Int8Array) { divisor = 127; signed = true; }
    else if (array instanceof Uint8Array) divisor = 255;
    else throw new Error('Unsupported normalized cat attribute');
    var values = new Float32Array(attribute.count * attribute.itemSize);
    var stride = interleaved ? attribute.data.stride : attribute.itemSize;
    var offset = interleaved ? attribute.offset : 0;
    for (var i = 0; i < attribute.count; i++) for (var j = 0; j < attribute.itemSize; j++) {
      var value = array[i * stride + offset + j] / divisor;
      values[i * attribute.itemSize + j] = signed ? Math.max(-1, value) : value;
    }
    return new T.BufferAttribute(values, attribute.itemSize);
  }

  function sameSkeleton(a, b) {
    if (a.bones.length !== b.bones.length) return false;
    for (var i = 0; i < a.bones.length; i++) {
      if (a.bones[i] !== b.bones[i]) return false;
      var x = a.boneInverses[i].elements, y = b.boneInverses[i].elements;
      for (var j = 0; j < 16; j++) if (x[j] !== y[j]) return false;
    }
    return true;
  }

  function prepare(scene) {
    var geometries = new Set(), skeletons = [];
    scene.traverse(function (node) {
      if (!node.isMesh) return;
      var geometry = node.geometry;
      if (!geometries.has(geometry)) {
        geometries.add(geometry);
        ['position', 'normal', 'uv', 'uv2', 'skinWeight'].forEach(function (name) {
          var attribute = geometry.getAttribute(name);
          if (attribute) geometry.setAttribute(name, decoded(attribute));
        });
        if (geometry.morphAttributes.position) geometry.morphAttributes.position = geometry.morphAttributes.position.map(decoded);
        geometry.boundingBox = null; geometry.boundingSphere = null;
      }
      if (!node.isSkinnedMesh) return;
      var shared = skeletons.find(function (candidate) { return sameSkeleton(candidate, node.skeleton); });
      if (shared) node.bind(shared, node.bindMatrix);
      else skeletons.push(node.skeleton);
      node.frustumCulled = false;
    });
    // Template bounds and selection use the familiar seated silhouette.
    // The skeleton inverse binds still belong to the standing mesh.
    scene.traverse(function (node) {
      if (node.isBone && node.userData.seat) node.position.fromArray(node.userData.seat);
      if (!node.isSkinnedMesh || !node.morphTargetDictionary || node.morphTargetDictionary.Seat !== 0) return;
      var original = node.geometry;
      var pair = { rest: fixedSurface(original, true), walk: fixedSurface(original, false) };
      poseGeometries.set(pair.rest, pair);
      poseGeometries.set(pair.walk, pair);
      node.geometry = pair.rest;
      node.material.morphTargets = false;
      node.material.morphNormals = false;
      node.material.needsUpdate = true;
    });
    return scene;
  }

  function seatedBounds(scene) {
    var box = new T.Box3().makeEmpty(), point = new T.Vector3();
    scene.updateMatrixWorld(true);
    scene.traverse(function (node) {
      if (!node.isMesh) return;
      var positions = node.geometry.attributes.position;
      if (positions.normalized) throw new Error('Prepare cat attributes before measuring its pose');
      for (var i = 0; i < positions.count; i++) box.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld));
    });
    return box;
  }

  function fixedSurface(original, applyTarget) {
    var geometry = new T.BufferGeometry();
    geometry.setIndex(original.index);
    Object.keys(original.attributes).forEach(function (name) { geometry.setAttribute(name, original.attributes[name]); });
    original.groups.forEach(function (group) { geometry.addGroup(group.start, group.count, group.materialIndex); });
    if (applyTarget) ['position', 'normal'].forEach(function (name) {
      var delta = original.morphAttributes[name] && original.morphAttributes[name][0];
      if (!delta) return;
      var basis = decoded(original.attributes[name]), values = new Float32Array(basis.count * 3);
      for (var i = 0; i < basis.count; i++) {
        values[i * 3] = basis.getX(i) + delta.getX(i);
        values[i * 3 + 1] = basis.getY(i) + delta.getY(i);
        values[i * 3 + 2] = basis.getZ(i) + delta.getZ(i);
      }
      geometry.setAttribute(name, new T.BufferAttribute(values, 3));
    });
    return geometry;
  }

  function specialize(scene) {
    // These two surfaces use a constant 0/1 completion, never an in-between pose.
    // Materialize both once per coat. Walking still uses the same skeleton and
    // exact full corrective coordinates/normals, without thousands of redundant
    // per-vertex morph additions or another morph shader on every game frame.
    scene.traverse(function (node) {
      if (!node.isMesh || !node.morphTargetDictionary) return;
      if (node.morphTargetDictionary['Walk calf phase 0'] === 0) {
        hiddenAtRest.add(node.geometry); node.visible = false;
      }
      if (node.morphTargetDictionary['Walk surface completion'] !== 0 || node.morphTargetInfluences.length !== 1) return;
      var original = node.geometry, pair = poseGeometries.get(original);
      if (!pair) {
        pair = { rest: fixedSurface(original, false), walk: fixedSurface(original, true) };
        poseGeometries.set(pair.rest, pair); poseGeometries.set(pair.walk, pair); poseGeometries.set(original, pair);
        // This small primitive is the previously hidden anatomical closure;
        // the 5,254-triangle original fur is always visible.
        if (original.index && original.index.count / 3 < 1000) {
          hiddenAtRest.add(pair.rest); hiddenAtRest.add(pair.walk);
        }
      }
      node.geometry = pair.rest;
      (Array.isArray(node.material) ? node.material : [node.material]).forEach(function (material) {
        // r128 selects the morph shader from material flags, not from the
        // geometry's attribute list. Disable both for this fixed surface.
        material.morphTargets = false; material.morphNormals = false; material.needsUpdate = true;
      });
    });
    scene.traverse(function (node) {
      if (!node.isSkinnedMesh) return;
      var walking = node.material, pair = poseMaterials.get(walking);
      if (!pair) {
        var seated = walking.clone(); seated.skinning = false;
        seated.onBeforeCompile = walking.onBeforeCompile;
        seated.customProgramCacheKey = walking.customProgramCacheKey;
        pair = { rest: seated, walk: walking };
        poseMaterials.set(seated, pair); poseMaterials.set(walking, pair);
      }
      node.material = pair.rest;
      if (hiddenAtRest.has(node.geometry)) node.visible = false;
    });
  }

  function setWalk(scene, walking) {
    scene.traverse(function (node) {
      if (node.isBone && node.userData.seat) node.position.fromArray(walking ? node.userData.stand : node.userData.seat);
      if (!node.isMesh) return;
      var pair = poseGeometries.get(node.geometry);
      if (pair) node.geometry = walking ? pair.walk : pair.rest;
      var materials = poseMaterials.get(node.material);
      if (materials) node.material = walking ? materials.walk : materials.rest;
      if (hiddenAtRest.has(node.geometry)) node.visible = walking;
    });
  }

  window.GardenCatGeometry = Object.freeze({ prepare: prepare, seatedBounds: seatedBounds, specialize: specialize, setWalk: setWalk });
})(window);



/* One opaque surface per Blender primitive. One standing skin and its seated shape key. Both endpoints use the same
 * indexed UV charts. Each clone owns its pose and shares the template arrays. */
(function (window) {
  'use strict';
  var T = window.THREE, surfaces = new WeakMap();

  function geometryFor(index, parts, originals) {
    var part = parts[index], seated = originals[index].geometry, walk = part.geometry;
    var g = surfaces.get(walk);
    if (g) return g;
    g = new T.BufferGeometry();
    g.setIndex(walk.index);
    Object.keys(walk.attributes).forEach(function (name) { g.setAttribute(name, walk.attributes[name]); });
    g.morphAttributes = walk.morphAttributes;
    g.morphTargetsRelative = walk.morphTargetsRelative;
    g.setAttribute('l2SeatPosition', seated.attributes.position);
    g.setAttribute('l2SeatNormal', seated.attributes.normal);
    var anatomy = window.GardenCatPose.weights(g.attributes.l2SeatPosition, g.attributes.skinIndex, part.skeleton.bones);
    if (part.userData.charts || g.attributes.color) {
      // The curled tail grazes the seated right foot. Keep all pads and
      // digits rigidly together even when the tip swishes past them.
      for (var i = 0; i < anatomy.count; i++) {
        var name = part.skeleton.bones[g.attributes.skinIndex.getX(i)].name;
        if (/Paw/.test(name)) anatomy.setXYZW(i, 0, 0, /^Front/.test(name) ? Math.sign(g.attributes.position.getX(i)) : 0, 0);
      }
    }
    g.setAttribute('catAnatomy', anatomy);
    surfaces.set(walk, g);
    return g;
  }


  // Both rigid eyeballs use the coat's atlas. Append their vertices once per
  // template so an actor can draw its coat, eyes and blink in a single pass.
  // The stage uses its own iris shader and keeps the two GLB primitives.
  var joined = new WeakMap();
  function withEyes(body, eye, head, bones) {
    if (joined.has(body)) return joined.get(body);
    var g = new T.BufferGeometry(), offset = body.attributes.position.count;
    var iris = eye.geometry.attributes, n = iris.position.count, joint = bones.indexOf(head);
    Object.keys(body.attributes).forEach(function (name) {
      var a = body.attributes[name], size = a.itemSize;
      var data = new a.array.constructor((offset + n) * size);
      data.set(a.array);
      var extra = data.subarray(offset * size);
      if (name === 'position' || name === 'l2SeatPosition') {
        var origin = name === 'position' ? head.userData.stand : head.userData.seat;
        for (var j = 0; j < extra.length; j++) extra[j] = iris.position.array[j] + origin[j % 3];
      } else if (name === 'skinIndex' || name === 'skinWeight' || name === 'catAnatomy') {
        // Negative chest weight tags an iris. Its only influence is Head.
        for (var i = 0; i < n; i++) extra[i * size] = name === 'skinIndex' ? joint : name === 'skinWeight' ? 1 : -1;
      } else {
        extra.set(iris[name === 'l2SeatNormal' ? 'normal' : name].array);
      }
      g.setAttribute(name, new T.BufferAttribute(data, size, a.normalized));
    });
    g.attributes.catAnatomy.rest = g.attributes.l2SeatPosition;
    var ids = new Uint16Array(body.index.count + eye.geometry.index.count);
    ids.set(body.index.array);
    for (var i = 0; i < eye.geometry.index.count; i++) ids[body.index.count + i] = offset + eye.geometry.index.getX(i);
    g.setIndex(new T.BufferAttribute(ids, 1));
    joined.set(body, g);
    return g;
  }

  function blinkShader(shader, blink) {
    shader.uniforms.catBlink = blink;
    shader.vertexShader = 'uniform vec3 catBlink; varying float vIris;\n' + shader.vertexShader
      .replace('#include <skinning_vertex>', [
        'vIris = step(catAnatomy.x, -.5);',
        'vec3 seatedPoint = l2SeatPosition;',
        'float closeEye = vIris * catBlink.x;',
        'transformed.y += (catBlink.y - transformed.y) * closeEye;',
        'seatedPoint.y += (catBlink.z - seatedPoint.y) * closeEye;',
        '#include <skinning_vertex>'
      ].join('\n'))
      .replace('catSeatPoint(l2SeatPosition)', 'catSeatPoint(seatedPoint)');
    shader.fragmentShader = 'uniform vec3 catBlink; varying float vIris;\n' + shader.fragmentShader
      .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', [
        'if (vIris > .5) {',
        '  vec3 iris = mix(diffuseColor.rgb, outgoingLight, .27);',
        '  outgoingLight = mix(iris, vec3(.011,.007,.013), smoothstep(.47,.90,catBlink.x));',
        '}',
        'gl_FragColor = vec4( outgoingLight, diffuseColor.a );'
      ].join('\n'));
  }

  function materialFor(src, pose) {
    var m = src.clone(), previous = src.onBeforeCompile, key = src.customProgramCacheKey();
    m.onBeforeCompile = function (shader, renderer) {
      previous.call(m, shader, renderer);
      window.GardenCatPose.skinShader(shader, pose);
      if (window.GardenCatFur && window.GardenCatFur.patchBaseMaterial) window.GardenCatFur.patchBaseMaterial(shader, renderer);
      if (pose.blink) blinkShader(shader, pose.blink);
    };
    m.customProgramCacheKey = function () { return key + (pose.blink ? '|garden-cat-iris' : '|garden-cat-pose-fur'); };
    return m;
  }

  function copyTransform(to, from) {
    to.position.copy(from.position); to.quaternion.copy(from.quaternion); to.scale.copy(from.scale);
  }

  function create(owner) {
    var model = owner.catModel, parts = [], bones = {}, shapes = window.GardenCatGeometry;
    if (!model || !shapes) return null;
    model.traverse(function (node) {
      if (node.isBone) bones[node.name.replace(/[^a-zA-Z]/g, '')] = node;
      if (node.isSkinnedMesh && !Array.isArray(node.material)) parts.push(node);
    });
    var head = bones.Head;
    if (!head || !bones.Body || !bones.TailRoot || !bones.FrontPawL || !bones.FrontPawR ||
        !bones.FrontLowerL || !bones.FrontLowerR || !parts.length) return null;
    var pose = { bones: bones, head: head, body: bones.Body, tailRoot: bones.TailRoot, tailMid: bones.TailMid, tailTip: bones.TailTip,
      stand: { value: 0 }, uEarFold: { value: 0 }, uPaws: { value: new T.Vector4(0,0,0,0) }, uTorso: { value: new T.Vector4(0,0,0,0) },
      uMotion: { value: new T.Vector4(0, 0, 0, 0) }, uEars: { value: new T.Vector2() }, uHeadMatrix: { value: new T.Matrix4() },
      parts: parts, face: [], eyes: [], materials: [], seatHead: new T.Object3D(), capturedHead: new T.Object3D() };
    head.updateMatrix();
    pose.inverseBindHead = head.matrix.clone().invert();
    shapes.setWalk(model, false);
    var seated = parts.map(function (p) { return { geometry: p.geometry, material: p.material, visible: p.visible }; });
    pose.original = seated;
    var eye = !owner.cutscene && parts.length === 1 && head.children.find(function (p) {
      return p.isMesh && p.userData.features && p.userData.features['Eye.L'] && p.material.map === parts[0].material.map;
    });
    if (eye) {
      if (!eye.geometry.boundingBox) eye.geometry.computeBoundingBox();
      var box = eye.geometry.boundingBox, line = (box.min.y + box.max.y) * .5 - .006;
      pose.blink = { value: new T.Vector3(0, head.userData.stand[1] + line, head.userData.seat[1] + line) };
    }
    var prepared;
    try {
      shapes.setWalk(model, true);
      prepared = parts.map(function (p, i) {
        var geometry = geometryFor(i, parts, seated);
        var material = materialFor(p.material, pose);
        pose.materials.push(material);
        return eye ? withEyes(geometry, eye, head, p.skeleton.bones) : geometry;
      });
    } catch (e) {
      pose.materials.forEach(function (m) { m.dispose(); });
      return null;
    } finally {
      shapes.setWalk(model, false);
    }
    parts.forEach(function (p, i) {
      p.geometry = prepared[i]; p.material = pose.materials[i];
      p.l2stand = pose.stand;
    });
    // Rigid eye/nose/whisker children use model-space coordinates offset by
    // the bind Head. Give them the same interpolated transform as the fur.
    pose.seatHead.name = 'CatPoseHead';
    head.parent.add(pose.seatHead);
    head.children.slice().forEach(function (part) {
      if (!part.isMesh || (owner.cutscene && /catchlight/i.test(part.name))) return;
      pose.seatHead.add(part); pose.face.push(part);
      if (!owner.cutscene && /eye|catchlight/i.test(part.name)) {
        var shine = /catchlight/i.test(part.name);
        if (!shine) {
          if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
          var bb = part.geometry.boundingBox;
          pose.eyeLine = part.position.y + part.scale.y * (bb.min.y + bb.max.y) * .5;
        }
        pose.eyes.push({ mesh: part, y: part.position.y, sy: part.scale.y, shine: shine });
      }
    });
    if (eye) eye.visible = false;
    captureSeat(pose); blend(pose, 0);
    // Start the mixer from the true bind, not the offset cached for Seat.
    if (head.userData.stand) head.position.fromArray(head.userData.stand);
    if (!owner.cutscene && window.GardenCatFur && window.GardenCatFur.attachToPose) pose.shellFur = window.GardenCatFur.attachToPose(owner, pose);
    return pose;
  }

  function captureSeat(pose) {
    copyTransform(pose.capturedHead, pose.head);
    pose.head.updateMatrix();
    pose.uHeadMatrix.value.multiplyMatrices(pose.head.matrix, pose.inverseBindHead);
  }

  function blend(pose, stand) {
    pose.stand.value = stand;
    var face = pose.seatHead, walk = pose.head;
    copyTransform(face, pose.capturedHead);
    face.position.lerp(walk.position, stand); face.scale.lerp(walk.scale, stand); face.quaternion.slerp(walk.quaternion, stand);
  }

  function blink(pose, lid) {
    if (pose.blink) pose.blink.value.x = .96 * lid;
    if (pose.eyeLine === undefined) return;
    for (var i = 0; i < pose.eyes.length; i++) {
      var eye = pose.eyes[i], mesh = eye.mesh, open = 1 - .96 * lid;
      mesh.scale.y = eye.sy * open;
      mesh.position.y = eye.y + (pose.eyeLine - .006 - eye.y) * (1 - open);
      if (eye.shine) mesh.visible = lid < .45;
    }
  }

  function dispose(pose) {
    if (pose.shellFur && window.GardenCatFur && window.GardenCatFur.detachRig) {
      window.GardenCatFur.detachRig(pose.shellFur);
      pose.shellFur = null;
    }
    blink(pose, 0);
    pose.face.forEach(function (p) { if (pose.blink) p.visible = true; pose.head.add(p); });
    pose.head.parent.remove(pose.seatHead);
    if (pose.head.userData.seat) pose.head.position.fromArray(pose.head.userData.seat);
    pose.parts.forEach(function (p, i) {
      var original = pose.original[i];
      p.geometry = original.geometry; p.material = original.material; p.visible = original.visible;
      delete p.l2stand;
    });
    pose.materials.forEach(function (m) { m.dispose(); });
  }

  window.GardenCatSurface = { create: create, captureSeat: captureSeat, blend: blend, blink: blink, dispose: dispose };
})(window);

/* Display poses for the four authored coats. Rest coordinates are in glTF metres,
 * +Y up, +Z forward. Every idle gesture can be sampled at any timeline second. */
(function (window) {
  'use strict';
  var TAU = 2 * Math.PI, T = window.THREE;

  function smooth(lo, hi, x) {
    var u = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
    return u * u * (3 - 2 * u);
  }

  // One event at a jittered offset inside each slot. Seeking backwards produces
  // the same ears/eyelids and consumes none of the game's random numbers.
  function noise(slot, salt) {
    var n = Math.sin(slot * 46.37 + salt * 17.61) * 43758.5453;
    return n - Math.floor(n);
  }
  function eventTime(t, period, phase, salt) {
    var time = t + 1.3 * phase, slot = Math.floor(time / period);
    return time - period * (slot + .08 + .46 * noise(slot, phase + salt));
  }
  function pulse(t, a, b, c, d) {
    return smooth(a, b, t) * (1 - smooth(c, d, t));
  }
  function sample(t, phase) {
    phase = phase || 0;
    var clock = t + 1.3 * phase;
    var blinkTime = eventTime(t, 4.1, phase, 2), variant = noise(Math.floor(clock / 4.1), phase + 23);
    var blink = variant < .22 ? pulse(blinkTime, 0, .16, .26, .56) : pulse(blinkTime, 0, .056, .088, .216);
    if (variant > .84) blink += pulse(blinkTime, .29, .35, .38, .52);
    var flickTime = eventTime(t, 5.6, phase, 9);
    var flick = pulse(flickTime, 0, .054, .054, .15) - .18 * pulse(flickTime, .12, .17, .17, .26);
    var curiosity = eventTime(t, 8.6, phase, 17);
    var turn = Math.floor(clock / 8.6), hold = 1 + noise(turn, phase + 31);
    var tilt = pulse(curiosity, 0, .48, .48 + hold, 1.06 + hold);
    var left = noise(Math.floor(clock / 5.6), phase + 4) > .5;
    var lean = noise(0, phase + 6), pawSide = lean > .5 ? 1 : -1;
    // Pause on a new point of interest. Each slot starts at the last target.
    var slot = Math.floor(clock / 3.8), look = smooth(0, .64, eventTime(t, 3.8, phase, 15));
    var dir = slot % 2 ? 1 : -1;
    var gaze = dir * ((.11 + .065 * noise(slot, phase)) * look -
      (.11 + .065 * noise(slot - 1, phase)) * (1 - look));
    var swish = pulse(eventTime(t, 5.4, phase, 12), 0, .38, 1.14, 2.3);
    var wave = Math.sin(t * (1.72 + .14 * Math.sin(phase)) + phase);
    return {
      breath: wave - .17 * (1 - wave * wave),
      yaw: gaze + .015 * Math.sin(t * .75 + phase),
      pitch: .042 * Math.sin(.87 * t + phase) - .06 * tilt,
      tilt: (lean - .5) * .16 + tilt * (noise(turn, phase + 19) > .5 ? .15 : -.15),
      earPulse: flick,
      earL: .055 + .12 * lean + (left ? .24 * flick : 0),
      earR: -.04 - .13 * (1 - lean) - (left ? 0 : .25 * flick),
      paw: pawSide * (.015 + .016 * noise(0, phase + 13)),
      tail: (.18 + .82 * swish) * Math.sin(t * 2.2 + phase),
      tailTip: (.22 + .78 * swish) * Math.sin(t * 2.2 + phase - .82) + .18 * flick,
      stretch: pulse(eventTime(t, 13.5, phase, 27), 0, .73, 1.18, 2.08),
      blink: blink
    };
  }

  // Resting tail centreline from the Blender sculpt, also used by the authored
  // Walk weights. Nearest-segment distance makes the field continuous where the
  // fused sitting mesh was split into separate body parts for the walking pose.
  var tail = [
    [.162,.142,-.115], [.240,.130,-.127], [.292,.151,-.115], [.321,.198,-.101],
    [.325,.262,-.081], [.302,.317,-.053], [.260,.334,-.038], [.237,.314,-.025]
  ];
  function tailWeight(x, y, z, tagged) {
    if (y > .39 || x < .05) return 0;
    var nearest = Infinity, along = 0;
    for (var i = 1; i < tail.length; i++) {
      var a = tail[i - 1], b = tail[i], dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
      var u = Math.max(0, Math.min(1, ((x-a[0])*dx + (y-a[1])*dy + (z-a[2])*dz) / (dx*dx+dy*dy+dz*dz)));
      var d = Math.hypot(x-a[0]-u*dx, y-a[1]-u*dy, z-a[2]-u*dz);
      if (d < nearest) { nearest = d; along = (i - 1 + u) / (tail.length - 1); }
    }
    return tagged ? along : along * (1 - smooth(.027, .057, nearest));
  }

  // Shared per template. One attribute supplies both the shader and the existing
  // stage's posed-vertex bounds probe. The paws and pelvis stay below the breath.
  function weights(position, joints, bones) {
    var data = new Float32Array(position.count * 4);
    for (var i = 0; i < position.count; i++) {
      var x = position.getX(i), y = position.getY(i), z = position.getZ(i), at = i * 4;
      var tailFraction = tailWeight(x, y, z, !!joints);
      var fore = (1 - smooth(.11, .26, y)) * smooth(.062, .135, z)
        * (1 - smooth(.054, .095, Math.abs(Math.abs(x) - .094)));
      data[at] = smooth(.115, .312, y) * (1 - smooth(.305, .485, y));
      data[at + 1] = smooth(.732, .844, y) * smooth(.082, .145, Math.abs(x));
      // Reuse the ear channel for the tail (negative). Only tail bones
      // sweep around the flank, even where a forepaw touches the curl.
      if (joints && bones[joints.getX(i)].name.startsWith('Tail')) {
        // The root is fused to the haunch up to radius .0963. Wag
        // and unwrap only beyond that collar, including on shell layers.
        var free = smooth(.097, .174, Math.hypot(x - .162, y - .142, z + .115));
        data[at + 1] = -free;
        tailFraction *= free;
      }
      data[at + 2] = Math.sign(x) * fore * (1 - smooth(.08, .6, tailFraction));
      if (joints) {
        var joint = bones[joints.getX(i)].name;
        // The standing rig has independent arm and haunch shells. The
        // wrapped tail and rear thigh can touch a paw but never join a swat.
        var arm = /^Front/.test(joint) ? 1 - smooth(.09, .315, y) : 0;
        data[at + 2] = Math.sign(x) * arm;
        if (!/^Tail/.test(joint)) tailFraction = 0;
      }
      data[at + 3] = tailFraction;
    }
    var mask = new T.BufferAttribute(data, 4);
    mask.rest = position;
    return mask;
  }

  // Load the front feet before extending the hips. Reversing the same
  // spatial offset lowers the haunch before the chest. The face keeps
  // the original clock and the entire tail shares the rump's timing.
  function standAt(t, rest, mask, i) {
    var y = rest.getY(i), z = rest.getZ(i);
    var lead = mask.getY(i) < 0 ? -1 : (2*smooth(-.06,.115,z)-1) * (1-smooth(.25,.42,y));
    return t + .52*t*(1-t)*lead;
  }

  var vertexShader = [
    'attribute vec4 catAnatomy;',
    'uniform vec4 catMotion;', // chest expansion, forepaw lead, tail base, tail tip
    'uniform vec2 catEars; uniform float catEarFold; uniform mat4 catHead;',
    'uniform vec4 catPaws;',  // left/right arm angle, shared reach, tail lift
    'uniform vec4 catTorso;', // chest drop, lean, hind sway, haunch compression
    'float catStandAt(vec3 p) {',
    '  float lead = catAnatomy.y < 0. ? -1. : (2.*smoothstep(-.06,.115,p.z)-1.) * (1.-smoothstep(.25,.42,p.y));',
    '  return catStand + .52*catStand*(1.-catStand)*lead;',
    '}',
    'float catSwing() { return abs(catAnatomy.z) * (catAnatomy.z < 0. ? catPaws.x : catPaws.y); }',
    'mat2 catBend(float a) { float c = cos(a), s = sin(a); return mat2(c,-s,s,c); }',
    'mat2 catEarTurn(vec3 p) {',
    '  float a = (p.x < 0.0 ? catEars.x : catEars.y) * max(0.,catAnatomy.y);',
    '  float c = cos(a), s = sin(a); return mat2(c,s,-s,c);',
    '}',
    // Before skinning, rotate around each ear's socket in standing bind
    // space. Seat -> Stand translates the head differently on the black coat.
    'vec3 catStandingEar(vec3 v, float point) {',
    '  if (catAnatomy.y <= 0.) return v;',
    '  vec3 pivot = point * (vec3(sign(position.x)*.137,.733,.08) + position - l2SeatPosition);',
    '  v -= pivot;',
    '  v.xy = catEarTurn(position) * v.xy;',
    '  v.yz = catBend(catEarFold * catAnatomy.y) * v.yz;',
    '  return v + pivot;',
    '}',
    'vec3 catSeatPoint(vec3 p) {',
    '  float neck = smoothstep(.305,.485,p.y), chest = max(0.,catAnatomy.x) * catMotion.x;',
    '  float poseWeight = catStandAt(p);',
    '  vec2 ear = vec2(sign(p.x)*.137,.733);',
    '  p.xy = ear + catEarTurn(p) * (p.xy - ear);',
    '  p += chest * vec3(.06*p.x, .009, .09*p.z-.006);',
    '  float arm = abs(catAnatomy.z), swing = catSwing();',
    '  if (swing > 0.) {',
    '    vec2 elbow = vec2(.174,.115);',
    '    p.yz = elbow + catBend(swing) * (p.yz - elbow);',
    '    p.y += .016 * sin(swing);',
    '  }',
    '  p.z += max(0.,catAnatomy.z*catMotion.y) + arm*catPaws.z;',
    '  float back = (1. - smoothstep(-.09,.12,p.z)) * smoothstep(.035,.17,p.y) * (1.-neck);',
    '  p += vec3(catTorso.z*back, -catTorso.w*back - catTorso.x*max(0.,catAnatomy.x), catTorso.y*max(0.,catAnatomy.x));',
    // The seated hook swings around the hip into the raised walking tail.
    // A linear blend collapses their cross sections into the haunch at
    // halfway. Add a partial rotation about the socket.
    // Mixing with Walk supplies the other factor in 4 * t * (1 - t).
    '  float arc = 2.70 * poseWeight * max(0.,-catAnatomy.y);',
    '  p += arc * cross(vec3(-.61,.78,.14),p-vec3(.162,.142,-.115));',
    '  float f = catAnatomy.w;',
    // Keep the unwrapping tip below the face until the base has turned.
    // The raised hook clears the outside of the thigh during the turn.
    '  p.x += .073 * arc * f;',
    '  p.y -= .104 * arc * f;',
    '  p.x += f * mix(catMotion.z,catMotion.w,f);',
    '  p.y += f*f * (.009+.22*catMotion.w) + smoothstep(.06,.79,f)*catPaws.w;',
    '  return mix(p,(catHead*vec4(p,1.0)).xyz,neck);',
    '}',
    'vec3 catSeatNormal(vec3 p, vec3 n) {',
    '  float neck = smoothstep(.305,.485,p.y), chest = max(0.,catAnatomy.x) * catMotion.x;',
    '  n.xy = catEarTurn(p) * n.xy;',
    '  if (catSwing() > 0.) n.yz = catBend(catSwing()) * n.yz;',
    '  n += 2.70 * catStandAt(p) * max(0.,-catAnatomy.y) * cross(vec3(-.61,.78,.14),n);',
    '  n.xz /= 1.0 + vec2(.06,.09) * chest;',
    '  return normalize(mix(n,mat3(catHead)*n,neck));',
    '}'
  ].join('\n');

  // The opaque coat and every shell need identical bind-space bends,
  // including normals, before applying the animated Head matrix.
  function skinShader(shader, pose) {
    shader.uniforms.catStand = pose.stand;
    shader.uniforms.catHead = pose.uHeadMatrix;
    shader.uniforms.catMotion = pose.uMotion;
    shader.uniforms.catEars = pose.uEars;
    shader.uniforms.catEarFold = pose.uEarFold;
    shader.uniforms.catPaws = pose.uPaws;
    shader.uniforms.catTorso = pose.uTorso;
    shader.vertexShader = 'uniform float catStand;\nattribute vec3 l2SeatPosition;\nattribute vec3 l2SeatNormal;\n' +
      vertexShader + '\n' + shader.vertexShader
        .replace('#include <skinnormal_vertex>', [
          'objectNormal = catStandingEar(objectNormal, 0.);',
          '#include <skinnormal_vertex>',
          'if (catStand < 1.) objectNormal = mix(catSeatNormal(l2SeatPosition, l2SeatNormal), objectNormal, catStandAt(l2SeatPosition));'
        ].join('\n'))
        .replace('#include <skinning_vertex>', [
          'transformed = catStandingEar(transformed, 1.);',
          '#include <skinning_vertex>',
          'if (catStand < 1.) transformed = mix(catSeatPoint(l2SeatPosition), transformed, catStandAt(l2SeatPosition));'
        ].join('\n'));
  }

  // CPU counterpart to catSeatPoint for measuring bounds of the surface drawn
  // by the GPU. Only called by existing on-demand cutscene inspection.
  var point = null;
  function seatPoint(pose, p, mask, i) {
    var motion = pose.uMotion.value, ears = pose.uEars.value;
    var poseWeight = pose.stand ? standAt(pose.stand.value, mask.rest, mask, i) : 0;
    var chest = Math.max(0, mask.getX(i)) * motion.x, neck = smooth(.305,.485,p.y);
    var pivot = Math.sign(p.x) * .137, angle = (p.x < 0 ? ears.x : ears.y) * Math.max(0, mask.getY(i));
    var c = Math.cos(angle), s = Math.sin(angle), x = p.x - pivot, y = p.y - .733;
    p.x = pivot + c*x - s*y; p.y = .733 + s*x + c*y;
    p.x += chest * .06 * p.x;
    p.y += chest * .009;
    p.z += chest * (.09*p.z-.006);
    var paws = pose.uPaws && pose.uPaws.value, torso = pose.uTorso && pose.uTorso.value;
    if (paws) {
      var arm = Math.abs(mask.getZ(i)), swing = arm * (mask.getZ(i) < 0 ? paws.x : paws.y);
      if (swing > 0) {
        var sy = p.y - .174, sz = p.z - .115, sn = Math.sin(swing), cs = Math.cos(swing);
        p.y = .174 + cs*sy + sn*(sz + .016);
        p.z = .115 - sn*sy + cs*sz;
      }
      p.z += arm * paws.z + Math.max(0, mask.getZ(i)*motion.y);
      var back = (1 - smooth(-.09,.12,p.z)) * smooth(.035,.17,p.y) * (1-neck);
      p.x += torso.z*back; p.y -= torso.w*back + torso.x*Math.max(0, mask.getX(i)); p.z += torso.y*Math.max(0, mask.getX(i));
    } else p.z += Math.max(0, mask.getZ(i)*motion.y);
    var arc = 2.70 * poseWeight * Math.max(0, -mask.getY(i));
    if (arc) {
      var dx = p.x - .162, dy = p.y - .142, dz = p.z + .115;
      p.x += arc * (.78*dz - .14*dy);
      p.y += arc * (.14*dx + .61*dz);
      p.z -= arc * (.61*dy + .78*dx);
    }
    var f = mask.getW(i);
    p.x += .073 * arc * f;
    p.y -= .104 * arc * f;
    p.x += f * (motion.z + (motion.w-motion.z)*f);
    p.y += f*f * (.009+.22*motion.w) + smooth(.06,.79,f)*(paws ? paws.w : 0);
    if (neck) {
      if (!point) point = new T.Vector3();
      p.lerp(point.copy(p).applyMatrix4(pose.uHeadMatrix.value), neck);
    }
    return p;
  }

  var q, euler;
  function turn(x, y, z) {
    if (!q) { q = new T.Quaternion(); euler = new T.Euler(); }
    return q.setFromEuler(euler.set(x, y, z, 'YXZ'));
  }

  // Called on the seated endpoint from rest (after any directed stage action).
  function seat(pose, motion, gazeStrength, motionStrength, mood) {
    if (gazeStrength === undefined) gazeStrength = 1;
    if (motionStrength === undefined) motionStrength = 1;
    var breath = (motion.breath + (mood && mood.breath || 0)) * motionStrength;
    var play = mood && mood.play > 0 ? mood.play : 0;
    var curl = mood && mood.curl > 0 ? mood.curl : 0;
    var sideSign = motion.paw >= 0 ? 1 : -1;
    var g = mood || {}, hug = g.hug || 0, coil = g.coil || 0, stretch = g.stretch || 0;
    var reach = g.reach || 0, wiggle = g.wiggle || 0, lift = g.lift || 0;
    var load = g.load || 0, sit = g.sit || 0;
    var drop = .06*coil + .038*stretch + .028*load + .023*sit - .024*lift;
    var lean = .044*coil + .049*stretch + .043*load + .032*lift;
    var pitch = motion.pitch * gazeStrength + (.22*curl + .10*coil - .07*hug - .1*stretch + .075*load + (g.pitch || 0)) * motionStrength;
    var headYaw = motion.yaw * gazeStrength + (sideSign*.14*curl + (g.yaw || 0)) * motionStrength;
    var headTilt = motion.tilt * gazeStrength + (sideSign*(.08*curl + .115*hug) + (g.roll || 0)) * motionStrength;
    // Meet the raised pad with the cheek instead of overextending the elbow.
    var groom = g.groom || 0;
    pose.head.position.y -= (drop + .012*coil + .08*groom) * motionStrength;
    pose.head.position.z += (lean + .06*groom) * motionStrength;
    pose.head.quaternion.multiply(turn(pitch, headYaw, headTilt));
    pose.body.scale.x *= 1 + .06*breath;
    pose.body.scale.z *= 1 + .09*breath;
    var paw = motion.paw, side = paw > 0 ? 'R' : 'L';
    pose.bones['FrontPaw' + side].position.z += Math.abs(paw);
    pose.bones['FrontLower' + side].position.z += Math.abs(paw)*.4;
    var perk = (.11 * play - .09* hug + .08*load) * motionStrength;
    pose.uEars.value.set((motion.earL + (g.earL || 0)) * motionStrength - perk,
      (motion.earR + (g.earR || 0)) * motionStrength + perk);
    if (pose.uEarFold) pose.uEarFold.value = 0;
    if (pose.uPaws) {
      pose.uPaws.value.set(g.left || 0, g.right || 0, reach + .043*stretch,
        .073*play + .048*stretch + .064*lift + .044*hug).multiplyScalar(motionStrength);
      // Keep the upper thigh over the planted haunch during the pre-pounce crouch.
      pose.uTorso.value.set(drop, lean, .032*wiggle, .043*sit).multiplyScalar(motionStrength);
    }
    pose.uMotion.value.set(breath, paw, .011 * motion.tail * motionStrength,
      (.039 * (motion.tailTip + (g.tailTip || 0)) + .026*wiggle) * motionStrength);
    window.GardenCatSurface.captureSeat(pose);
  }

  // The joints are siblings, so the elbow and pad must explicitly follow
  // the shoulder. Rotate just the reaching leg about its own socket.
  var fore, aim, swat;
  function batPetal(b, side, amount, target) {
    if (!fore) { fore = new T.Vector3(); aim = new T.Vector3(); swat = new T.Quaternion(); }
    var arm = b['FrontUpper'+side], lower = b['FrontLower'+side], paw = b['FrontPaw'+side];
    var bend = turn(-1.09, 0, side === 'L' ? .13 : -.13);
    var extra = 0;
    if (target) {
      // Aim the whole limb at the blossom. Limit extension for a distant
      // petal and let the shoulder follow, keeping the wrist connected.
      fore.subVectors(paw.position,arm.position);
      aim.set(0,target.y,target.z-.055).sub(arm.position);
      extra = amount * Math.min(.065, Math.max(0, aim.length()-fore.length()));
      bend.setFromUnitVectors(fore.normalize(),aim.normalize());
    }
    bend = swat.identity().slerp(bend,amount);
    arm.quaternion.premultiply(bend);
    lower.position.sub(arm.position).applyQuaternion(bend).add(arm.position);
    lower.quaternion.premultiply(bend);
    paw.position.sub(arm.position).applyQuaternion(bend).add(arm.position);
    paw.quaternion.premultiply(bend);
    if (extra) {
      arm.position.addScaledVector(aim,.28*extra);
      lower.position.addScaledVector(aim,.64*extra);
      paw.position.addScaledVector(aim,extra);
    }
  }

  function trunk(pose, a, strength) {
    var b = pose.bones, head = pose.head;
    var hips = (.034*a.wiggle + .10*a.pelvis)*strength;
    var drop = (.058*a.coil + .045*a.sniff)*strength;
    var lean = (.066*a.reachForward + .056*a.sniff)*strength;
    b.Pelvis.position.x += hips;
    b.Pelvis.position.y -= .38*drop;
    b.Pelvis.quaternion.premultiply(turn(0, -.12*a.wiggle*strength, a.pelvis*strength));
    b.Spine.position.y -= .72*drop;
    b.Spine.position.x += .36*hips;
    b.Spine.quaternion.premultiply(turn(.92*drop, 0, a.spine*strength));
    b.Chest.position.y -= drop;
    b.Chest.position.z += .42*lean;
    b.Chest.quaternion.premultiply(turn(drop, 0, a.chest*strength));
    b.Neck.position.y -= 1.21*drop;
    b.Neck.position.z += .7*lean;
    b.Neck.quaternion.premultiply(turn(.16*a.sniff*strength, 0, a.neck*strength));
    head.position.y -= 1.48*drop;
    head.position.z += lean;
    if (a.boop && a.target) {
      // Tip of the exported Nose relative to Head. Both actors meet at
      // the same height and depth, even with unequal sizes and coats.
      var black = pose.owner.kind.id === 'black';
      var y = black ? -.06177 : -.06001, z = black ? .20726 : .20134;
      var amount = a.boop*strength;
      head.position.y += (a.target.y - y - head.position.y)*amount;
      head.position.z += (a.target.z - z - head.position.z)*amount;
    }
    if (a.sniff && a.target) {
      head.position.z += Math.max(-.04,Math.min(.07,a.target.z-.56))*a.sniff*strength;
      head.position.y += Math.max(-.05,Math.min(.05,a.target.y-.31))*a.sniff*strength;
    }
    if (a.bat) batPetal(b, a.left ? 'L' : 'R', a.bat*strength, a.target);
    if (a.air) {
      var reach = .89*a.air;
      b.FrontLowerL.position.z += .5*reach; b.FrontLowerR.position.z += .5*reach;
      b.FrontPawL.position.z += reach; b.FrontPawR.position.z += reach;
    }
    pose.tailRoot.position.x += hips;
    pose.tailMid.position.x += hips + .035*a.tailTip*strength;
    pose.tailTip.position.x += hips + .084*a.tailTip*strength;
  }

  // Walk still owns distance, cadence and the foot contacts. A faster gait
  // adds a little forward carriage and a higher tail above that same clip.
  function gait(pose, cycle, strength, gesture, motion) {
    if (strength === undefined) strength = 1;
    var g = gesture || {}, bank = g.bank || 0, phase = cycle * TAU;
    // In a partial rise seat() already set these, including its load perk.
    if (motion) pose.uEars.value.set((motion.earL + (g.earL || 0)) * strength,
      (motion.earR + (g.earR || 0)) * strength);
    pose.uEarFold.value = (g.fold || 0) * strength;
    var a = g.standing, trot = (g.trot || 0)*strength;
    var sway = a && a.target ? 1-a.stance : 1;
    pose.head.quaternion.premultiply(turn(
      (g.pitch || 0)*strength + .095*trot, (.042*Math.sin(phase - .5)*sway + (g.yaw || 0))*strength,
      ((-.024*Math.sin(phase + .3) - .055*bank)*sway + (a ? a.roll : 0))*strength));
    if (a) trunk(pose,a,strength);
    if (trot) {
      pose.head.position.y -= .019*trot;
      pose.head.position.z += .018*trot;
      pose.bones.Chest.quaternion.premultiply(turn(.048*trot,0,0));
      pose.bones.Neck.position.y -= .009*trot;
    }
    var mid = pose.tailMid, tip = pose.tailTip, base = pose.tailRoot;
    var tuck = pose.owner.catRoute && pose.owner.catRoute.tuck || 0;
    // Pull the head back over the chest as the tail rises on the narrow porch.
    pose.head.position.z -= .040 * tuck;
    if (!mid || !tip || !(bank || tuck || g.rush || trot)) return;
    var rotation = turn(.43*tuck + .09*(g.rush || 0)*strength + .16*trot, .21*bank*strength, 0);
    mid.position.sub(base.position).applyQuaternion(rotation).add(base.position);
    tip.position.sub(base.position).applyQuaternion(rotation).add(base.position);
    base.quaternion.premultiply(rotation);
    mid.quaternion.premultiply(rotation);
    tip.quaternion.premultiply(rotation);
  }

  window.GardenCatPose = {
    skinShader: skinShader,
    sample: sample, pulse: pulse, smooth: smooth, weights: weights, standAt: standAt, vertexShader: vertexShader, seatPoint: seatPoint, seat: seat, gait: gait,
    create: function (owner) {
      if (owner.catPose) return owner.catPose;
      var pose = window.GardenCatSurface.create(owner);
      if (pose) { pose.owner = owner; owner.catPose = pose; }
      return pose;
    },
    blend: function (pose, amount) { window.GardenCatSurface.blend(pose, amount); },
    blink: function (pose, lid) { window.GardenCatSurface.blink(pose, lid); },
    dispose: function (pose) {
      if (!pose || !pose.owner) return;
      window.GardenCatSurface.dispose(pose);
      pose.owner.catPose = null;
      pose.owner = null;
    }
  };
})(window);

/* cat-shell-fur.js — Lightweight 3-tier Shell Fur system for 暮色浮岛 V9.7 (Three.js r128, ES5).
 *
 * Three quality tiers (auto-selected by GPU/device + FPS auto-downgrade, or user override):
 *   - high: 4-6 shell layers (default 5) in 1 Draw Call via setDrawRange, lightweight vertex-lit Lambert shader
 *   - mid:  2 shell layers in 1 Draw Call + subtle soft rim
 *   - low:  0 shell layers (0 extra Draw Calls, 0 extra triangles) + base-mesh velvet soft-rim glow ("0层柔光")
 *
 * Key optimizations vs Stage-A prototype (cat-shell-prototype):
 *   - Replaces MeshStandardMaterial PBR + 3x triplanar sampling + per-pixel pow() with vertex-lit
 *     MeshLambertMaterial + single UV texture2D lookup + vertex-hoisted cutoff/AO/Fresnel curves.
 *   - Compact shared 128x128 seamless procedural fur-strand DataTexture (64 KB GPU memory total).
 *   - Shared BufferGeometry per coat template (WeakMap cache) and shared base skeleton + GardenCatPose
 *     dual-pose deformation (Seated / Idle / Curl / Stand-up / Walk stay locked vertex-for-vertex).
 *   - Attached as sibling of owner.catModel inside owner.catVisual's base group so catModel's base mesh
 *     hierarchy and paw bounds remain completely unchanged.
 */
(function (window, document) {
  'use strict';
  var T = window.THREE;
  var STORAGE_KEY = 'healingGarden.furQuality.v1';
  var MAX_LAYERS = 6;
  var DEFAULT_HIGH_LAYERS = 5; // within 4-6 layers

  var TIER_CFG = {
    high: { layers: DEFAULT_HIGH_LAYERS, furLength: 0.025, droop: 0.011, density: 13.5, rim: 0.34, softGlow: 0.0 },
    mid:  { layers: 2,                   furLength: 0.019, droop: 0.008, density: 12.0, rim: 0.28, softGlow: 0.24 },
    low:  { layers: 0,                   furLength: 0.0,   droop: 0.0,   density: 12.0, rim: 0.0,  softGlow: 1.0 }
  };

  var sharedFurTex = null;
  var shellGeoCache = new WeakMap();
  var maskCache = new WeakMap();
  var activeRigs = [];

  // Shared uniforms updated in O(1) when quality tier changes (zero shader recompile)
  var globalU = {
    uShellCount: { value: DEFAULT_HIGH_LAYERS },
    uFurLength: { value: TIER_CFG.high.furLength },
    uGravityDroop: { value: TIER_CFG.high.droop },
    uFurDensity: { value: TIER_CFG.high.density },
    uRimStrength: { value: TIER_CFG.high.rim },
    uLowSoftGlow: { value: TIER_CFG.high.softGlow }
  };

  var state = {
    mode: 'auto',          // 'auto' | 'manual'
    tier: 'mid',           // 'high' | 'mid' | 'low'
    highLayers: DEFAULT_HIGH_LAYERS,
    layers: 2,
    detectedTier: 'mid',
    detectReason: 'default',
    rendererName: '',
    autoDowngrades: 0,
    frameSamples: [],
    slowAccumSec: 0,
    avgFrameMs: 0,
    inited: false
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smoothstep(e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function queryParam(key) {
    try {
      var s = window.location && window.location.search ? String(window.location.search) : '';
      var m = new RegExp('[?&]' + key + '=([^&#]*)').exec(s);
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }
  }

  function readSavedPref() {
    try {
      var v = window.localStorage ? window.localStorage.getItem(STORAGE_KEY) : null;
      return (v === 'auto' || v === 'high' || v === 'mid' || v === 'low') ? v : null;
    } catch (e) { return null; }
  }

  function writeSavedPref(v) {
    try {
      if (window.localStorage) window.localStorage.setItem(STORAGE_KEY, v);
    } catch (e) { /* private mode / quota: ignore */ }
  }

  /* ---- Deterministic 128x128 seamless procedural fur-strand DataTexture (64 KB) ---- */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getFurTexture() {
    if (sharedFurTex) return sharedFurTex;
    var size = 128, rng = mulberry32(20261214);
    var data = new Uint8Array(size * size * 4);
    var hPrim = new Float32Array(size * size);
    var hFine = new Float32Array(size * size);
    var aoBuf = new Float32Array(size * size);

    function splat(gridN, rMin, rMax, aspectY, hPow, targetH, targetAO) {
      var cell = size / gridN;
      for (var gy = 0; gy < gridN; gy++) {
        for (var gx = 0; gx < gridN; gx++) {
          var cx = (gx + 0.12 + 0.76 * rng()) * cell;
          var cy = (gy + 0.12 + 0.76 * rng()) * cell;
          var rad = (rMin + (rMax - rMin) * rng()) * cell;
          var radY = rad * aspectY;
          var peak = 0.30 + 0.70 * Math.pow(rng(), hPow);
          var rX = Math.ceil(rad), rY = Math.ceil(radY);
          var ix0 = Math.floor(cx), iy0 = Math.floor(cy);
          for (var dy = -rY; dy <= rY; dy++) {
            var ndy = (iy0 + dy - cy) / radY, ndy2 = ndy * ndy;
            if (ndy2 >= 1) continue;
            var py = (iy0 + dy + size * 4) % size, row = py * size;
            for (var dx = -rX; dx <= rX; dx++) {
              var ndx = (ix0 + dx - cx) / rad, d2 = ndx * ndx + ndy2;
              if (d2 >= 1) continue;
              var profile = Math.pow(1 - Math.sqrt(d2), 0.72);
              var hv = peak * profile;
              var idx = row + ((ix0 + dx + size * 4) % size);
              if (hv > targetH[idx]) targetH[idx] = hv;
              if (targetAO) targetAO[idx] = Math.min(1, targetAO[idx] + profile * 0.45);
            }
          }
        }
      }
    }

    splat(22, 0.58, 0.92, 1.32, 0.65, hPrim, aoBuf);
    splat(34, 0.46, 0.78, 1.40, 0.80, hPrim, aoBuf);
    splat(52, 0.42, 0.74, 1.45, 0.72, hFine, null);

    for (var i = 0; i < size * size; i++) {
      var hp = clamp(hPrim[i], 0, 1);
      var hf = clamp(hFine[i], 0, 1);
      var ao = clamp(0.36 + 0.64 * Math.pow(Math.min(1, aoBuf[i]), 0.62), 0, 1);
      data[i * 4]     = Math.round(hp * 255);
      data[i * 4 + 1] = Math.round(hf * 255);
      data[i * 4 + 2] = Math.round(ao * 255);
      data[i * 4 + 3] = 255;
    }

    sharedFurTex = new T.DataTexture(data, size, size, T.RGBAFormat);
    sharedFurTex.wrapS = T.RepeatWrapping;
    sharedFurTex.wrapT = T.RepeatWrapping;
    sharedFurTex.magFilter = T.LinearFilter;
    sharedFurTex.minFilter = T.LinearMipmapLinearFilter;
    sharedFurTex.generateMipmaps = true;
    sharedFurTex.needsUpdate = true;
    return sharedFurTex;
  }

  /* ---- Anatomical fur-length mask (nose/eye surrounds/paw pads = 0, chest/cheeks/tail = long) ---- */
  function computeFurMask(geo) {
    var cached = maskCache.get(geo);
    if (cached) return cached;
    var standing = geo.getAttribute('position');
    var pos = geo.getAttribute('l2SeatPosition') || standing;
    var nrm = geo.getAttribute('l2SeatNormal') || geo.getAttribute('normal');
    var normal = new T.Vector3();
    var si = geo.getAttribute('skinIndex');
    var sw = geo.getAttribute('skinWeight');
    var anatomy = geo.getAttribute('catAnatomy');
    var count = pos.count;
    var maskArr = new Float32Array(count * 2); // (furLengthMask, ruffWeight)

    for (var i = 0; i < count; i++) {
      if (anatomy && anatomy.getX(i) < 0) continue; // smooth eyeballs
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // Three r128's CPU readers return the raw signed shorts for GLB normals.
      // Use the direction cosine so the ear rim stays distinct from its lining.
      if (nrm) normal.fromBufferAttribute(nrm, i).normalize();
      var wHead = 0, wTail = 0, wTailOuter = 0, wPaw = 0;
      if (si && sw) {
        for (var k = 0; k < 4; k++) {
          var j = k === 0 ? si.getX(i) : k === 1 ? si.getY(i) : k === 2 ? si.getZ(i) : si.getW(i);
          var w = k === 0 ? sw.getX(i) : k === 1 ? sw.getY(i) : k === 2 ? sw.getZ(i) : sw.getW(i);
          if (j === 2) wHead += w;
          else if (j === 23) wTail += w;
          else if (j === 24 || j === 25) { wTail += w; wTailOuter += w; }
          else if (j === 9 || j === 14 || j === 17 || j === 22) wPaw += w;
        }
      }

      var mask = 0.66, ruff = 0.55;
      if (wHead > 0.2) {
        var cheek = smoothstep(0.105, 0.192, Math.abs(x)) * (1 - smoothstep(0.63, 0.735, y)) * smoothstep(0.47, 0.55, y);
        var backH = smoothstep(0.08, -0.04, z) * smoothstep(0.58, 0.68, y);
        var hLen = 0.40 + 0.48 * cheek + 0.18 * backH;
        mask = mask * (1 - wHead) + hLen * wHead;
        ruff = ruff * (1 - wHead) + (0.30 + 0.65 * cheek) * wHead;
      }
      if (y > 0.72) {
        var earT = smoothstep(0.72, 0.76, y);
        var innerEar = earT * smoothstep(0.30, 0.68, normal.z) * (1 - smoothstep(0.18, 0.225, Math.abs(x)));
        var earTip = smoothstep(0.82, 0.885, y);
        mask = (mask * (1 - earT) + (0.36 + 0.16 * earTip) * earT) * (1 - 0.78 * innerEar);
        ruff = ruff * (1 - earT) + (0.25 + 0.30 * earTip) * earT;
      }
      var chest = smoothstep(0.03, 0.11, z) * smoothstep(0.18, 0.30, y) * (1 - smoothstep(0.38, 0.47, y)) * (1 - smoothstep(0.09, 0.17, Math.abs(x)));
      var neck = smoothstep(0.345, 0.397, y) * (1 - smoothstep(0.435, 0.485, y));
      // Extend the local coat towards the bib and collar lengths. Both weights
      // vanish on the face, leaving its short forehead and pink inner ears bare.
      mask += Math.max((1 - mask) * chest, (0.88 - mask) * neck);
      ruff += (1 - ruff) * chest;
      if (wTail > 0.05) {
        var tLen = 0.84 + 0.16 * Math.min(1, wTailOuter);
        mask = mask * (1 - wTail) + tLen * wTail;
        ruff = ruff * (1 - wTail) + (0.85 + 0.15 * Math.min(1, wTailOuter)) * wTail;
      }
      if (wPaw > 0.15) {
        var pLen = 0.36 + 0.14 * smoothstep(0.04, 0.14, y);
        mask = mask * (1 - wPaw * 0.85) + pLen * (wPaw * 0.85);
        ruff = ruff * (1 - wPaw * 0.70) + 0.30 * (wPaw * 0.70);
      }

      // Exclusions: eyes, nose/mouth, paw soles
      var eL = Math.hypot((x + 0.095) / 1.12, y - 0.624, (z - 0.242) / 1.35);
      var eR = Math.hypot((x - 0.095) / 1.12, y - 0.624, (z - 0.242) / 1.35);
      mask *= smoothstep(0.064, 0.095, eL) * smoothstep(0.064, 0.095, eR);
      var nd = Math.hypot(x / 1.15, y - 0.548, z - 0.266);
      mask *= smoothstep(0.038, 0.072, nd);
      if (y < 0.048) {
        var soleY = smoothstep(0.014, 0.038, y);
        var downN = smoothstep(-0.25, -0.65, normal.y);
        mask *= (1 - (1 - soleY) * (0.55 + 0.45 * downN)) * smoothstep(0.010, 0.026, y);
      }
      // Rear soles face the camera in Seat. Use their standing height
      // to keep all twenty pads bare through the entire roll.
      if (wPaw > 0.95) mask *= smoothstep(0.015, 0.053, standing.getY(i));
      maskArr[i * 2] = clamp(mask, 0, 1);
      maskArr[i * 2 + 1] = clamp(ruff, 0, 1);
    }

    var attr = new T.BufferAttribute(maskArr, 2);
    maskCache.set(geo, attr);
    return attr;
  }

  /* ---- Build cached 1-Draw-Call multi-layer shell geometry (layers 1..6) ---- */
  function getShellGeometry(baseGeo) {
    var cached = shellGeoCache.get(baseGeo);
    if (cached) return cached;

    var furMask = computeFurMask(baseGeo);
    var pos = baseGeo.getAttribute('position');
    var nrm = baseGeo.getAttribute('normal');
    var uv = baseGeo.getAttribute('uv');
    var si = baseGeo.getAttribute('skinIndex');
    var sw = baseGeo.getAttribute('skinWeight');
    var seatPos = baseGeo.getAttribute('l2SeatPosition') || pos;
    var seatNrm = baseGeo.getAttribute('l2SeatNormal') || nrm;
    var anat = baseGeo.getAttribute('catAnatomy');
    var idx = baseGeo.index;
    if (!pos || !nrm || !uv || !si || !sw || !idx) return null;

    var srcMap = new Int32Array(pos.count);
    for (var m = 0; m < pos.count; m++) srcMap[m] = -1;
    var used = [], tris = [];
    for (var i = 0; i < idx.count; i += 3) {
      var a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      if (furMask.getX(a) < 0.02 && furMask.getX(b) < 0.02 && furMask.getX(c) < 0.02) continue;
      var t3 = [a, b, c];
      for (var k = 0; k < 3; k++) {
        var sv = t3[k];
        if (srcMap[sv] === -1) { srcMap[sv] = used.length; used.push(sv); }
        tris.push(srcMap[sv]);
      }
    }

    var vPerLayer = used.length, iPerLayer = tris.length;
    var totV = vPerLayer * MAX_LAYERS, totI = iPerLayer * MAX_LAYERS;
    var posA = new Float32Array(totV * 3), nrmA = new Float32Array(totV * 3);
    var spA = new Float32Array(totV * 3), snA = new Float32Array(totV * 3);
    var uvA = new Float32Array(totV * 2);
    var siA = new Uint16Array(totV * 4), swA = new Float32Array(totV * 4);
    var anA = anat ? new Float32Array(totV * 4) : null;
    var furA = new Float32Array(totV * 3); // (furMask, shellIndex 1..6, ruffWeight)
    var idxA = totV > 65535 ? new Uint32Array(totI) : new Uint16Array(totI);

    for (var layer = 0; layer < MAX_LAYERS; layer++) {
      var vOff = layer * vPerLayer, iOff = layer * iPerLayer, shNum = layer + 1.0;
      for (var lv = 0; lv < vPerLayer; lv++) {
        var s = used[lv], d = vOff + lv;
        posA[d * 3] = pos.getX(s); posA[d * 3 + 1] = pos.getY(s); posA[d * 3 + 2] = pos.getZ(s);
        nrmA[d * 3] = nrm.getX(s); nrmA[d * 3 + 1] = nrm.getY(s); nrmA[d * 3 + 2] = nrm.getZ(s);
        spA[d * 3] = seatPos.getX(s); spA[d * 3 + 1] = seatPos.getY(s); spA[d * 3 + 2] = seatPos.getZ(s);
        snA[d * 3] = seatNrm.getX(s); snA[d * 3 + 1] = seatNrm.getY(s); snA[d * 3 + 2] = seatNrm.getZ(s);
        uvA[d * 2] = uv.getX(s); uvA[d * 2 + 1] = uv.getY(s);
        siA[d * 4] = si.getX(s); siA[d * 4 + 1] = si.getY(s); siA[d * 4 + 2] = si.getZ(s); siA[d * 4 + 3] = si.getW(s);
        swA[d * 4] = sw.getX(s); swA[d * 4 + 1] = sw.getY(s); swA[d * 4 + 2] = sw.getZ(s); swA[d * 4 + 3] = sw.getW(s);
        if (anA) {
          anA[d * 4] = anat.getX(s); anA[d * 4 + 1] = anat.getY(s); anA[d * 4 + 2] = anat.getZ(s); anA[d * 4 + 3] = anat.getW(s);
        }
        furA[d * 3] = furMask.getX(s);
        furA[d * 3 + 1] = shNum;
        furA[d * 3 + 2] = furMask.getY(s);
      }
      for (var li = 0; li < iPerLayer; li++) idxA[iOff + li] = vOff + tris[li];
    }

    var g = new T.BufferGeometry();
    g.setIndex(new T.BufferAttribute(idxA, 1));
    g.setAttribute('position', new T.BufferAttribute(posA, 3));
    g.setAttribute('normal', new T.BufferAttribute(nrmA, 3));
    g.setAttribute('l2SeatPosition', new T.BufferAttribute(spA, 3));
    g.setAttribute('l2SeatNormal', new T.BufferAttribute(snA, 3));
    g.setAttribute('uv', new T.BufferAttribute(uvA, 2));
    g.setAttribute('skinIndex', new T.BufferAttribute(siA, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(swA, 4));
    if (anA) g.setAttribute('catAnatomy', new T.BufferAttribute(anA, 4));
    g.setAttribute('aShellFur', new T.BufferAttribute(furA, 3));

    var entry = { geometry: g, indicesPerLayer: iPerLayer, trianglesPerLayer: iPerLayer / 3 };
    shellGeoCache.set(baseGeo, entry);
    return entry;
  }

  /* ---- Lightweight vertex-lit Lambert Shell Fur material ---- */
  function createShellMaterial(baseMat, pose) {
    var furTex = getFurTexture();
    var mat = new T.MeshLambertMaterial({
      map: baseMat.map || null,
      color: baseMat.color ? baseMat.color.clone() : new T.Color(0xffffff),
      side: T.FrontSide,
      transparent: false,
      depthWrite: true,
      skinning: true
    });
    mat.name = 'CatShellFurLambert';
    mat.customProgramCacheKey = function () { return 'xiantu-cat-shell-lambert-v1'; };
    mat.onBeforeCompile = function (shader, renderer) {
      shader.uniforms.uFurTex = { value: furTex };
      shader.uniforms.uShellCount = globalU.uShellCount;
      shader.uniforms.uFurLength = globalU.uFurLength;
      shader.uniforms.uGravityDroop = globalU.uGravityDroop;
      shader.uniforms.uFurDensity = globalU.uFurDensity;
      shader.uniforms.uRimStrength = globalU.uRimStrength;
      window.GardenCatPose.skinShader(shader, pose);

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          [
            '#include <common>',
            'attribute vec3 aShellFur;',
            'uniform float uShellCount;',
            'uniform float uFurLength;',
            'uniform float uGravityDroop;',
            'uniform float uFurDensity;',
            'varying vec2 vFurUV;',
            'varying float vShellCutoff;',
            'varying float vShellShade;',
            'varying float vShellRim;',
            'varying float vShellValid;'
          ].join('\n')
        )
        .replace(
          '#include <project_vertex>',
          [
            'vec4 shellWorldPos = modelMatrix * vec4( transformed, 1.0 );',
            '{',
            '  float h = aShellFur.y / max( uShellCount, 1.0 );',
            '  float effMask = aShellFur.x;',
            '  vec3 worldN = normalize( mat3( modelMatrix ) * normalize( objectNormal ) );',
            '  vec3 worldDown = vec3( 0.0, -1.0, 0.0 );',
            '  vec3 droopDir = worldDown - worldN * min( dot( worldDown, worldN ), 0.0 ) * 0.85;',
            '  float hCurve = pow( h, 0.88 );',
            '  float droopAmt = h * h * uGravityDroop * effMask * ( 0.45 + 0.55 * aShellFur.z );',
            '  shellWorldPos.xyz += worldN * ( hCurve * uFurLength * effMask ) + droopDir * droopAmt;',
            '  float edgeF = smoothstep( 0.02, 0.24, effMask );',
            '  vShellValid = effMask;',
            '  vShellCutoff = mix( 0.12, 0.82, pow( h, 0.80 ) ) + ( 1.0 - edgeF ) * 0.30 * h;',
            '  vShellShade = mix( 0.74, 1.12, pow( h, 0.65 ) );',
            '  vec3 viewDirW = normalize( cameraPosition - shellWorldPos.xyz );',
            '  float ndv = clamp( abs( dot( worldN, viewDirW ) ), 0.0, 1.0 );',
            '  vShellRim = pow( 1.0 - ndv, 2.2 ) * h * smoothstep( 0.08, 0.48, effMask );',
            '  vFurUV = uv * uFurDensity + vec2( 0.0, h * h * ( 0.08 + uGravityDroop * 3.2 ) );',
            '}',
            'vec4 mvPosition = viewMatrix * shellWorldPos;',
            'gl_Position = projectionMatrix * mvPosition;'
          ].join('\n')
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          [
            '#include <common>',
            'uniform sampler2D uFurTex;',
            'uniform float uRimStrength;',
            'varying vec2 vFurUV;',
            'varying float vShellCutoff;',
            'varying float vShellShade;',
            'varying float vShellRim;',
            'varying float vShellValid;'
          ].join('\n')
        )
        .replace(
          '#include <map_fragment>',
          [
            '#include <map_fragment>',
            '{',
            '  if ( vShellValid < 0.02 ) discard;',
            '  vec4 strand = texture2D( uFurTex, vFurUV );',
            '  float strandH = strand.r * 0.72 + strand.g * 0.28;',
            '  if ( strandH < vShellCutoff ) discard;',
            '  diffuseColor.rgb *= vShellShade * mix( 0.90, 1.07, strand.b );',
            '}'
          ].join('\n')
        )
        .replace(
          'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
          [
            '{',
            '  vec3 rimTint = diffuseColor.rgb * 0.62 + vec3( 0.32, 0.24, 0.16 );',
            '  outgoingLight += rimTint * vShellRim * uRimStrength;',
            '}',
            'gl_FragColor = vec4( outgoingLight, diffuseColor.a );'
          ].join('\n')
        );

      if (renderer && renderer.outputEncoding === T.LinearEncoding) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <encodings_fragment>', 'gl_FragColor = LinearTosRGB( gl_FragColor );');
      }
    };
    return mat;
  }

  /* ---- Apply tier uniforms & update draw ranges across all active cat rigs ---- */
  function applyTier(tier, highLayersOpt) {
    if (tier !== 'high' && tier !== 'mid' && tier !== 'low') tier = 'mid';
    if (highLayersOpt !== undefined) state.highLayers = clamp(Math.round(highLayersOpt), 4, MAX_LAYERS);
    var cfg = TIER_CFG[tier];
    var layers = tier === 'high' ? state.highLayers : cfg.layers;
    state.tier = tier;
    state.layers = layers;
    globalU.uShellCount.value = Math.max(1, layers);
    globalU.uFurLength.value = cfg.furLength;
    globalU.uGravityDroop.value = cfg.droop;
    globalU.uFurDensity.value = cfg.density;
    globalU.uRimStrength.value = cfg.rim;
    globalU.uLowSoftGlow.value = cfg.softGlow;

    for (var i = activeRigs.length - 1; i >= 0; i--) {
      var rig = activeRigs[i];
      if (!rig || !rig.owner || !rig.owner.catModel || !rig.owner.catModel.parent) { activeRigs.splice(i, 1); continue; }
      syncRig(rig);
    }
  }

  function ensureRigMesh(rig) {
    if (rig.mesh) return true;
    if (!rig.owner || !rig.owner.catModel || !rig.owner.catModel.parent || !rig.baseMesh) return false;
    var entry = getShellGeometry(rig.baseMesh.geometry);
    if (!entry) return false;
    var shellGeo = new T.BufferGeometry();
    shellGeo.setIndex(entry.geometry.index);
    var attrs = entry.geometry.attributes;
    for (var name in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, name)) shellGeo.setAttribute(name, attrs[name]);
    }
    var shellMat = createShellMaterial(rig.baseMesh.material, rig.pose);
    var shellMesh = new T.SkinnedMesh(shellGeo, shellMat);
    shellMesh.name = 'CatShellFur';
    shellMesh.userData.isCatShellFur = true;
    shellMesh.bind(rig.baseMesh.skeleton, rig.baseMesh.bindMatrix);
    shellMesh.frustumCulled = false;
    // Sibling of owner.catModel inside owner.catVisual's base group -> identical transform,
    // while keeping owner.catModel's mesh list untouched for existing posture/gait checks.
    rig.owner.catModel.parent.add(shellMesh);
    rig.mesh = shellMesh;
    rig.material = shellMat;
    rig.geometry = shellGeo;
    rig.indicesPerLayer = entry.indicesPerLayer;
    rig.trianglesPerLayer = entry.trianglesPerLayer;
    return true;
  }

  function syncRig(rig) {
    var layers = state.layers;
    if (layers <= 0) {
      if (rig.mesh) {
        rig.mesh.visible = false;
        rig.geometry.setDrawRange(0, 0);
      }
    } else {
      if (!ensureRigMesh(rig)) return;
      rig.mesh.visible = rig.baseMesh.visible;
      rig.geometry.setDrawRange(0, layers * rig.indicesPerLayer);
    }
  }

  /* ---- Hardware & environment auto-tier detection ---- */
  function readRendererName(renderer) {
    try {
      var gl = renderer && renderer.getContext ? renderer.getContext() : null;
      if (!gl) {
        var r = window.__l3Render;
        gl = r && r.getContext ? r.getContext() : null;
      }
      if (!gl) return '';
      var dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    } catch (e) { return ''; }
  }

  function detectTier(renderer) {
    var q = queryParam('fur');
    if (q) {
      var qLower = q.toLowerCase();
      if (qLower === 'low' || qLower === '0') return { mode: 'manual', tier: 'low', reason: 'query:' + q };
      if (qLower === 'mid' || qLower === '2') return { mode: 'manual', tier: 'mid', reason: 'query:' + q };
      if (qLower === 'high') return { mode: 'manual', tier: 'high', layers: DEFAULT_HIGH_LAYERS, reason: 'query:' + q };
      var qn = parseInt(qLower, 10);
      if (qn >= 4 && qn <= MAX_LAYERS) return { mode: 'manual', tier: 'high', layers: qn, reason: 'query:' + q };
    }

    var saved = readSavedPref();
    if (saved && saved !== 'auto') {
      return { mode: 'manual', tier: saved, reason: 'saved:' + saved };
    }

    var rName = readRendererName(renderer);
    state.rendererName = rName;
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var mem = Number(navigator.deviceMemory || 0);
    var cores = Number(navigator.hardwareConcurrency || 0);
    var mobile = ('ontouchstart' in window) || Math.min(window.innerWidth || 999, window.innerHeight || 999) <= 520;

    if (reduced) return { mode: 'auto', tier: 'low', reason: 'reduced-motion' };
    if (/swiftshader|llvmpipe|software|basic render|mesa offscreen/i.test(rName)) {
      return { mode: 'auto', tier: 'low', reason: 'software-webgl' };
    }
    if ((mem > 0 && mem <= 2) || (cores > 0 && cores <= 2) || /mali-4|mali-t|adreno\s*\(tm\)\s*[34]|powervr\s*sgx/i.test(rName)) {
      return { mode: 'auto', tier: 'low', reason: 'low-end-device' };
    }
    if (mobile && ((mem > 0 && mem <= 4) || (cores > 0 && cores <= 4) || /adreno\s*\(tm\)\s*[56]|mali-g[567]/i.test(rName))) {
      return { mode: 'auto', tier: 'mid', reason: 'mobile-mid' };
    }
    if (mobile) {
      return { mode: 'auto', tier: 'mid', reason: 'mobile-default' };
    }
    return { mode: 'auto', tier: 'high', layers: DEFAULT_HIGH_LAYERS, reason: 'desktop-hw' };
  }

  function initTier(renderer) {
    if (state.inited && !renderer) return;
    state.inited = true;
    var d = detectTier(renderer);
    state.mode = d.mode;
    state.detectedTier = d.tier;
    state.detectReason = d.reason;
    applyTier(d.tier, d.layers);
  }

  /* ---- Runtime FPS adaptive auto-downgrade ---- */
  function sampleFrame(dt) {
    if (state.mode !== 'auto' || state.tier === 'low' || !activeRigs.length) {
      state.slowAccumSec = 0;
      return;
    }
    if (!isFinite(dt) || dt <= 0 || dt > 0.25) return;
    var ms = dt * 1000;
    state.frameSamples.push(ms);
    if (state.frameSamples.length > 30) state.frameSamples.shift();
    if (state.frameSamples.length < 15) return;
    var sum = 0;
    for (var i = 0; i < state.frameSamples.length; i++) sum += state.frameSamples[i];
    state.avgFrameMs = sum / state.frameSamples.length;
    var threshold = state.tier === 'high' ? 36 : 42; // <27.8 FPS high->mid, <23.8 FPS mid->low
    if (state.avgFrameMs > threshold) {
      state.slowAccumSec += dt;
      if (state.slowAccumSec >= 2.5) {
        var prev = state.tier;
        var next = prev === 'high' ? 'mid' : 'low';
        state.slowAccumSec = 0;
        state.frameSamples.length = 0;
        state.autoDowngrades++;
        applyTier(next);
        if (window.GardenTelemetry && window.GardenTelemetry.track) {
          window.GardenTelemetry.track('runtime_health', {
            kind: 'fur_tier_downgrade',
            from: prev,
            to: next,
            avgFrameMs: Math.round(state.avgFrameMs * 10) / 10
          });
        }
      }
    } else {
      state.slowAccumSec = Math.max(0, state.slowAccumSec - dt * 0.5);
    }
  }

  /* ---- Attach Shell Fur to a GardenCatSurface pose ---- */
  function findFurPart(parts) {
    var best = null, bestCount = 0;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p || !p.isSkinnedMesh || !p.geometry || !p.geometry.index || !p.geometry.getAttribute('uv')) continue;
      var cnt = p.geometry.index.count;
      if (cnt > bestCount) { best = p; bestCount = cnt; }
    }
    return bestCount >= 6000 ? best : null;
  }

  function attachToPose(owner, pose) {
    if (!T || !owner || !pose || !pose.parts || !owner.catModel || !owner.catModel.parent) return null;
    if (!state.inited) initTier();
    var furPart = findFurPart(pose.parts);
    if (!furPart) return null;

    var rig = {
      owner: owner,
      pose: pose,
      baseMesh: furPart,
      mesh: null,
      material: null,
      geometry: null,
      indicesPerLayer: 0,
      trianglesPerLayer: 0
    };
    activeRigs.push(rig);
    syncRig(rig);
    return rig;
  }

  function detachRig(rig) {
    if (!rig) return;
    var idx = activeRigs.indexOf(rig);
    if (idx >= 0) activeRigs.splice(idx, 1);
    if (rig.mesh && rig.mesh.parent) rig.mesh.parent.remove(rig.mesh);
    if (rig.material) rig.material.dispose();
    if (rig.geometry) rig.geometry.dispose();
  }

  /* ---- Base material soft-rim glow patch for low-tier ("0层柔光", vertex-hoisted Fresnel) ---- */
  function patchBaseMaterial(shader, renderer, hasContacts) {
    shader.uniforms.uLowSoftGlow = globalU.uLowSoftGlow;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vCatSoftRim;'
      )
      .replace(
        '#include <project_vertex>',
        [
          '#include <project_vertex>',
          '{',
          '  vec3 softN = normalize( mat3( modelMatrix ) * normalize( objectNormal ) );',
          '  vec3 softW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
          '  float ndv = clamp( abs( dot( softN, normalize( cameraPosition - softW ) ) ), 0.0, 1.0 );',
          '  vCatSoftRim = pow( 1.0 - ndv, 2.2 ) * smoothstep( 0.03, 0.16, transformed.y );',
          '}'
        ].join('\n')
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uLowSoftGlow;\nvarying float vCatSoftRim;'
      )
      .replace(
        'gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
        [
          'if ( uLowSoftGlow > 0.01 ) {',
          '  vec3 softTint = diffuseColor.rgb * 0.55 + vec3( 0.28, 0.22, 0.16 );',
          // A joint hidden by the neighbouring surface is not a silhouette.
          '  outgoingLight += softTint * ( vCatSoftRim * uLowSoftGlow * 0.42 )' + (hasContacts ? ' * (1. - contact)' : '') + ';',
          '}',
          'gl_FragColor = vec4( outgoingLight, diffuseColor.a );'
        ].join('\n')
      );
  }

  function onContextRestored() {
    if (sharedFurTex) sharedFurTex.needsUpdate = true;
    for (var i = 0; i < activeRigs.length; i++) {
      if (activeRigs[i].material) activeRigs[i].material.needsUpdate = true;
    }
  }

  function setTier(tier, opts) {
    opts = opts || {};
    if (tier === 'auto') {
      state.mode = 'auto';
      if (opts.persist !== false) writeSavedPref('auto');
      var d = detectTier();
      state.detectedTier = d.tier;
      state.detectReason = d.reason;
      applyTier(d.tier, d.layers);
      return state.tier;
    }
    if (tier !== 'high' && tier !== 'mid' && tier !== 'low') return state.tier;
    state.mode = opts.auto ? 'auto' : 'manual';
    if (opts.persist !== false && !opts.auto) writeSavedPref(tier);
    applyTier(tier, opts.layers);
    return state.tier;
  }

  function setLayers(n) {
    var clamped = clamp(Math.round(n), 0, MAX_LAYERS);
    state.mode = 'manual';
    if (clamped === 0) applyTier('low');
    else if (clamped <= 2) {
      applyTier('mid');
      state.layers = clamped;
      globalU.uShellCount.value = clamped;
      for (var i = 0; i < activeRigs.length; i++) syncRig(activeRigs[i]);
    } else {
      applyTier('high', clamp(clamped, 4, MAX_LAYERS));
    }
    return state.layers;
  }

  function getState() {
    var alive = 0, tris = 0;
    for (var i = 0; i < activeRigs.length; i++) {
      var r = activeRigs[i];
      if (r && r.owner && r.owner.catModel && r.owner.catModel.parent) {
        alive++;
        if (state.layers > 0 && r.mesh && r.mesh.visible) tris += Math.round(state.layers * r.trianglesPerLayer);
      }
    }
    return {
      mode: state.mode,
      tier: state.tier,
      layers: state.layers,
      highLayers: state.highLayers,
      softGlow: globalU.uLowSoftGlow.value,
      detectedTier: state.detectedTier,
      detectReason: state.detectReason,
      rendererName: state.rendererName,
      activeCats: alive,
      extraDrawCallsPerCat: state.layers > 0 ? 1 : 0,
      shellTrianglesTotal: tris,
      autoDowngrades: state.autoDowngrades,
      avgFrameMs: Math.round(state.avgFrameMs * 10) / 10
    };
  }

  window.GardenCatFur = {
    TIERS: ['high', 'mid', 'low'],
    MAX_LAYERS: MAX_LAYERS,
    init: initTier,
    detectTier: detectTier,
    attachToPose: attachToPose,
    detachRig: detachRig,
    patchBaseMaterial: patchBaseMaterial,
    sampleFrame: sampleFrame,
    onContextRestored: onContextRestored,
    setTier: setTier,
    setLayers: setLayers,
    getTier: function () { return state.tier; },
    getLayers: function () { return state.layers; },
    state: getState
  };
})(window, document);

/* Walk runs at full weight in standing bind space. Interpolate the drawn
 * surface toward the seated shape without changing the gameplay actor. */
(function (window) {
  'use strict';
  var P = window.GardenCatPose;
  var RISE = .42, SETTLE = .49;
  var strength = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? .3 : 1;

  // Absolute cue times keep film seeks, repeated poses and the lightweight
  // coats in step. No extra random draws or timers on the gameplay clock.
  function expression(k, t, sample, stand, settling) {
    var pulse = P.pulse, p = k.phase || 0, alert = k.catInterest || 0;
    var g = { yaw: k.catLookYaw || 0, pitch: k.catLookPitch || 0,
      bank: k.catBank || 0, rush: k.state === 'lure' ? 1 : 0,
      trot: k.moving ? P.smooth(.55,1.05,k.catDrive || 0) : 0,
      curl: k.curl || 0, play: alert, left: 0, right: 0, lid: 0 };
    var side = sample.paw < 0 ? 'L' : 'R';
    if (settling) g.sit = P.smooth(0, .72, stand);
    else g.load = pulse(stand, 0, .22, .28, 1);
    // L2 kittens reserve their stretches at a transition. Other chapter
    // actors keep the original timeline sampler.
    if (k.state === 'idle' && !alert && !k.kind) {
      g.stretch = sample.stretch * (1-stand);
      g.lid = .97*P.smooth(.56,.76,g.stretch);
    } else if (k.state === 'play' && k.yarn) {
      var period = 3.45 + .54*Math.sin(p), age = k.playT || 0, u = age % period;
      var spring = pulse(u, .72, .9, .94, 1.18);
      g.coil = pulse(u, .18, .53, .73, .91) + .42*pulse(u, 1, 1.13, 1.17, 1.4);
      g.wiggle = pulse(u, .35, .48, .68, .81)*Math.sin(29*u+p);
      g.play = 1;
      g.lift = spring;
      var first = 1.03*pulse(u, .71, .88, .95, 1.2);
      var second = .89*pulse(u, 1.42, 1.56, 1.64, 1.91);
      var left = (k.catAlternateTaps || Math.floor(age / period) % 2 === 0) === (side === 'L');
      g.left = left ? first : second; g.right = left ? second : first;
      g.roll = (left ? 1 : -1)*.105*(first-second);
      g.lid = .22*pulse(u, 1.06, 1.12, 1.14, 1.27);
    } else if (k.state === 'hug') {
      var h = k.hugT || 0, hold = pulse(h, 0, .14, .82, 1.06);
      var knead = pulse(h, .13, .32, .66, .87);
      g.hug = hold; g.lid = .97*pulse(h, .035, .125, .82, .955);
      g.pitch = -.065*hold;
      g.yaw += .16*Math.sin(8*h)*hold;
      g.left = (.44 + .14*Math.sin(16*h))*knead;
      g.right = (.44 - .14*Math.sin(16*h))*knead;
    } else if (k.state === 'hop') {
      var jump = (k.hopT || 0)/k.hopDur;
      g.lift = pulse(jump, .15, .36, .65, .85);
      g.coil = pulse(jump, 0, .15, .15, .26) + pulse(jump, .72, .84, .84, 1);
      g.left = .72*g.lift; g.right = .55*g.lift;
      g.pitch = (.5-jump)*-.63*g.lift;
    } else if (alert) {
      g[side === 'L' ? 'left' : 'right'] = alert*(.32+.21*Math.sin(4.5*t+p));
    }
    return window.GardenCatActions ? window.GardenCatActions.overlay(k, t, g) : g;
  }

  function motionOf(k) {
    if (k.catMotion !== undefined) return k.catMotion;
    var pose = P.create(k);
    if (!pose) return (k.catMotion = null);
    // The mixer skips unchanged tracks. Snapshot the whole rig, including
    // the four trunk joints, before any procedural offsets. Ears on these
    // coats are vertices weighted to Head, not separate joints.
    var bones = [];
    k.catModel.traverse(function (b) {
      if (!b.isBone) return;
      bones.push({ bone: b, p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone(),
        walkP: b.position.clone(), walkQ: b.quaternion.clone(), walkS: b.scale.clone() });
    });
    // Aim a turning foot at the actual mid-stance point of this rig.
    var pawZ = ['FrontPawL', 'FrontPawR', 'RearPawL', 'RearPawR'].map(function (name) {
      return pose.bones[name].position.z;
    });
    return (k.catMotion = { pose: pose, bones: bones, pawZ: pawZ, progress: 0, running: false });
  }

  function restore(m, clip) {
    for (var i = 0; i < m.bones.length; i++) {
      var b = m.bones[i];
      b.bone.position.copy(clip ? b.walkP : b.p);
      b.bone.quaternion.copy(clip ? b.walkQ : b.q);
      b.bone.scale.copy(clip ? b.walkS : b.s);
    }
  }

  function restoreSeat(m) {
    restore(m, false);
    var head = m.pose.head;
    if (head.userData.seat) head.position.fromArray(head.userData.seat);
  }

  // Keep each contact in island space through support. During swing, blend
  // *from the saved toe-off offset*, never the last rendered offset. Aim at
  // the next mid-stance using the curvature measured during recovery.
  function plant(k, m, phase, dt) {
    var b = m.pose.bones, path = m.path;
    if (!path) path = m.path = { feet: [{}, {}, {}, {}] };
    var dx = k.x-path.x, dz = k.z-path.z, dyaw = k.yaw-path.yaw;
    path.x = k.x; path.z = k.z; path.yaw = k.yaw;
    var sc = k.size*k.catWalkScale, d = Math.hypot(dx,dz)/sc;
    if (!isFinite(d) || d > .16 || Math.abs(dyaw) > .4) {
      path.active = false;
      return;
    }
    var sn = Math.sin(k.yaw), cs = Math.cos(k.yaw);
    var travel = m.stepDistance/sc;
    // A stall or sit holds the last walking offsets. Never reach backwards
    // toward an old footprint while the actor is being picked up or pushed.
    var hold = m.settling || travel <= 1e-7;
    var turning = !hold && Math.abs(dyaw) > 1e-7;
    var curve = turning ? dyaw/travel : 0;
    var residual = false;
    for (var i = 0; i < 4; i++) {
      var rear = i >= 2, side = i%2 ? 'R' : 'L', foot = path.feet[i];
      var u = (phase + (rear ? .25 : 0) + (i%2 ? .5 : 0)) % 1;
      var paw = b[(rear ? 'RearPaw' : 'FrontPaw') + side];
      var x = paw.position.x, z = paw.position.z;
      if (!path.active || !(turning || path.curving)) {
        foot.dx = foot.dz = foot.angle = 0;
        foot.swing = false;
      } else if (!hold && u < .51) {
        foot.dx = ((foot.x-k.x)*cs - (foot.z-k.z)*sn)/sc - x;
        foot.dz = ((foot.x-k.x)*sn + (foot.z-k.z)*cs)/sc - z;
        foot.angle -= dyaw;
        if (turning && u < .10) {
          // A turn may have started since the last swing. Ease the imprint
          // around the arc while rolling onto the heel.
          var distance = k.catWalkStride*(.30-u), heading = curve*distance;
          var z0 = z-distance, radius = d/dyaw;
          var vx = x*Math.cos(heading) + z0*Math.sin(heading) + radius*(1-Math.cos(heading)) - x;
          var vz = z0*Math.cos(heading) - x*Math.sin(heading) + radius*Math.sin(heading) - z;
          var weight = Math.min(1-Math.exp(-dt*20), dt*.88/Math.max(.001,Math.hypot(vx-foot.dx,vz-foot.dz)));
          foot.dx += (vx-foot.dx)*weight; foot.dz += (vz-foot.dz)*weight;
          foot.angle += (heading-foot.angle)*weight;
        }
        foot.swing = false;
      } else if (!hold) {
        if (!foot.swing) {
          foot.swing = true;
          foot.fromX = foot.dx; foot.fromZ = foot.dz; foot.fromA = foot.angle;
          foot.toX = foot.toZ = foot.toA = 0;
        }
        var tx = 0, tz = 0, a = 0;
        if (turning) {
          var lead = k.catWalkStride*.30, center = m.pawZ[i];
          a = curve*lead;
          var R = d/dyaw;
          tx = x*Math.cos(a) + center*Math.sin(a) + R*(1-Math.cos(a)) - x;
          tz = center*Math.cos(a) - x*Math.sin(a) + R*Math.sin(a) - center - lead;
        }
        // Stop adjusting the landing as the toes touch down. A last-moment
        // change of target is absorbed by the *next* step.
        var follow = (1-Math.exp(-dt*22))*(1-P.smooth(.79,.97,u));
        foot.toX += (tx-foot.toX)*follow;
        foot.toZ += (tz-foot.toZ)*follow;
        foot.toA += (a-foot.toA)*follow;
        var t = P.smooth(.635,.97,u);
        foot.dx = (1-t)*foot.fromX + t*foot.toX;
        foot.dz = (1-t)*foot.fromZ + t*foot.toZ;
        foot.angle = (1-t)*foot.fromA + t*foot.toA;
      }
      foot.x = k.x + ((x+foot.dx)*cs + (z+foot.dz)*sn)*sc;
      foot.z = k.z + ((z+foot.dz)*cs - (x+foot.dx)*sn)*sc;
      if (Math.abs(foot.dx)+Math.abs(foot.dz)+Math.abs(foot.angle) < 1e-6) continue;
      residual = true;
      placeFoot(b, rear, side, paw, foot.dx, foot.dz, foot.angle);
    }
    path.active = true; path.curving = turning || residual;
  }
  var up = new window.THREE.Vector3(0,1,0), turn = new window.THREE.Quaternion();

  // The deform joints are siblings. Rotate the whole bent leg about the
  // shoulder/hip, distributing any small change in reach along the chain.
  // Share some yaw with the limb so it meets the turned paw at the wrist.
  var from = new window.THREE.Vector3(), to = from.clone(), reach = from.clone();
  var bend = new window.THREE.Quaternion();
  function steer(joint, pivot, weight) {
    joint.position.sub(pivot).applyQuaternion(bend).add(pivot).addScaledVector(reach,weight);
    joint.quaternion.premultiply(bend);
  }
  function placeFoot(b, rear, side, paw, dx, dz, angle) {
    var leg = rear ? 'Rear' : 'Front', upper = b[leg+'Upper'+side], pivot = upper.position;
    from.subVectors(paw.position,pivot);
    to.copy(from); to.x += dx; to.z += dz;
    turn.setFromAxisAngle(up,.35*angle);
    from.applyQuaternion(turn);
    var extra = to.length() - from.length();
    bend.setFromUnitVectors(from.normalize(),to.normalize()).multiply(turn);
    reach.copy(to).multiplyScalar(extra);
    upper.quaternion.premultiply(bend);
    steer(b[leg+'Lower'+side],pivot,.48);
    if (rear) {
      steer(b['Haunch'+side],pivot,.20);
      steer(b['RearAnkle'+side],pivot,.79);
    }
    paw.position.x += dx; paw.position.z += dz;
    paw.quaternion.premultiply(turn.setFromAxisAngle(up,angle));
  }

  // A short toe curl leaves the grass, then opens into the reach. Preserve
  // both ends of the planted section of Walk. The shin socket must follow
  // its paw through the same arc, since these bones are siblings.
  var across = new window.THREE.Vector3(1,0,0);
  function flex(b, cycle, amount) {
    for (var i = 0; i < 4; i++) {
      var rear = i >= 2, side = i%2 ? 'R' : 'L';
      var u = (cycle + (rear ? .25 : 0) + (i%2 ? .5 : 0)) % 1;
      if (u <= .65 || u >= .96) continue;
      var lift = P.pulse(u, .65, .74, .79, .95)*amount;
      var pitch = ((rear ? .13 : .10)*P.pulse(u,.65,.72,.735,.82)
        - (rear ? .09 : .07)*P.pulse(u,.77,.84,.855,.96))*amount;
      var paw = b[(rear ? 'RearPaw' : 'FrontPaw') + side];
      var q = turn.setFromAxisAngle(across,pitch);
      if (rear) {
        var ankle = b['RearAnkle'+side];
        ankle.position.sub(paw.position).applyQuaternion(q).add(paw.position);
        ankle.position.y += .007*lift;
        ankle.quaternion.premultiply(q);
      } else b['FrontLower'+side].position.y += .003*lift;
      paw.position.y += .007*lift;
      paw.quaternion.premultiply(q);
    }
  }

  // For a known path there is no need to store the previous frame. Find the
  // mid-stance footprint by distance and apply the relative transform between
  // that point and today's tangent. This also works during a backward seek.
  function track(k, pose, cycle, here, sample) {
    var b = pose.bones, scale = k.catWalkScale*k.size;
    flex(b, cycle, strength);
    var sn = Math.sin(here.yaw), cs = Math.cos(here.yaw);
    // The stage centres the longer walking cat inside its personal space.
    var origin = k.catVisual ? k.catVisual.position.z / k.catWalkScale : 0;
    // During a cinematic rise the chest may still face the viewer.
    // Ease onto the tangent as the body turns to take the first step.
    var alignment = here.stand === undefined ? 1 : P.smooth(.6, 1, here.stand);
    for (var i = 0; i < 4; i++) {
      var rear = i >= 2, side = i%2 ? 'R' : 'L';
      var u = (cycle + (rear ? .25 : 0) + (i%2 ? .5 : 0)) % 1;
      if (u > .82) u -= 1;
      // Finish the swing before steering into a tight corner. Contact
      // stays locked over the full mid-stance interval on either route.
      var support = alignment * P.pulse(u, -.06, .098, .50, .735);
      if (!support) continue;
      var paw = b[(rear ? 'RearPaw' : 'FrontPaw') + side];
      var lead = (.30 - u)*k.catWalkStride;
      var q = sample(here.d + lead*scale), a = q.yaw-here.yaw;
      var x = paw.position.x, z = paw.position.z + origin - lead;
      var dx = (q.x-here.x)/scale, dz = (q.z-here.z)/scale;
      var tx = cs*dx - sn*dz + x*Math.cos(a) + z*Math.sin(a) - x;
      var tz = sn*dx + cs*dz - x*Math.sin(a) + z*Math.cos(a) - paw.position.z - origin;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      placeFoot(b, rear, side, paw, tx*support, tz*support, a*support);
    }
  }

  function render(k, m, t, stand, scale, dt, cycle, strength) {
    var action = k.catWalkAction, duration = action.getClip().duration;
    var sample = P.sample(t, k.phase);
    var g = expression(k, t, sample, stand, cycle === undefined ? m.settling : k.catSettling);
    // A stationary action uses the four planted feet of the standing bind.
    // Freezing Walk anywhere in its cycle would hold one paw in the air.
    var planted = cycle === undefined && m.settling && g.standing && g.standing.stance > 0;
    k.catBaseStand = planted ? stand : undefined;
    if (stand === 0 && m.running) {
      m.path = null;
      action.stop();
      m.running = false;
    }
    if (planted) stand += (1-stand)*g.standing.stance*strength;
    if (stand < 1) {
      restoreSeat(m);
      if (k.state === 'play' && k.yarn) {
        // At mid-swat the pad reaches .316 in model space. Reach the near
        // wrap of the ball with just that paw, keeping the other planted.
        var distance = Math.hypot(k.yarn.position.x-k.x, k.yarn.position.z-k.z);
        var lead = Math.max(0, (Math.min(distance, .54)-.12)/(k.size*k.catWalkScale) - .316);
        var left = Math.max(0, -sample.paw), right = Math.max(0, sample.paw);
        left += (lead-left)*P.smooth(0, .55, g.left)*strength;
        right += (lead-right)*P.smooth(0, .55, g.right)*strength;
        // The shader adds shared reach, then the signed lead on one side.
        g.reach = Math.min(left, right);
        sample.paw = right-left;
      }
      var gaze = 1 - Math.max(.85*g.curl, g.hug || 0, .88*g.play);
      P.seat(m.pose, sample, strength * gaze, strength * (1 - .5*g.curl), g);
    }
    if (planted) {
      restore(m,false);
      // An arrival or rain cue can catch a cat mid-step. Ease the final
      // clip sample into four-point support instead of snapping to bind.
      if (m.running) {
        for (var j = 0; j < m.bones.length; j++) {
          var saved = m.bones[j], remain = 1-g.standing.stance;
          saved.bone.position.lerp(saved.walkP, remain);
          saved.bone.quaternion.slerp(saved.walkQ, remain);
          saved.bone.scale.lerp(saved.walkS, remain);
        }
      }
      P.gait(m.pose, 0, strength, g, stand === 1 ? sample : null);
    } else if (stand > 0) {
      // On the first step give the mixer the standing Head, even if the
      // preceding sample captured a seated head for this very frame.
      restore(m, m.running);
      if (!m.running) {
        action.reset().play();
        // Start with the planted forepaw under its seated position.
        action.time = (sample.paw < 0 ? .25 : .75) * duration;
        m.running = true;
      }
      action.setEffectiveTimeScale(scale);
      if (cycle !== undefined) action.time = (cycle % 1) * duration;
      k.catMixer.update(dt);
      for (var i = 0; i < m.bones.length; i++) {
        var b = m.bones[i];
        b.walkP.copy(b.bone.position); b.walkQ.copy(b.bone.quaternion); b.walkS.copy(b.bone.scale);
      }
      P.gait(m.pose, action.time / duration, strength, g, stand === 1 ? sample : null);
      if (k.catRoute) track(k, m.pose, action.time/duration, k.catRoute, k.catRoute.atDistance);
      else {
        flex(m.pose.bones, action.time/duration, strength);
        if (cycle === undefined && k.kind && dt) plant(k, m, action.time/duration, dt);
      }
    }
    P.blend(m.pose, stand);
    P.blink(m.pose, Math.max(sample.blink, g.curl, g.lid));
    k.catStand = stand;
  }

  function step(k, moving, speed, dt, t) {
    if (!k || !k.catMixer || !k.catWalkAction) return false;
    var m = motionOf(k);
    if (!m) return false;
    t = Number.isFinite(t) ? t : (m.time || 0) + dt;
    m.time = t;
    m.settling = !moving;
    var duration = moving ? RISE : k.state === 'hug' ? .35 : SETTLE;
    m.progress = Math.max(0, Math.min(1, m.progress + (moving ? dt : -dt) / duration));
    if (m.progress < 1e-8) m.progress = 0;
    if (m.progress > 1 - 1e-8) m.progress = 1;
    var stand = m.progress * m.progress * (3 - 2 * m.progress);
    var stride = k.catWalkStride * k.catWalkScale * k.size;
    // Normally one cycle spans the exported stride. On a tighter bend than
    // the hip span, shorten the steps so a planted foot never has to make
    // a half-turn underneath the torso. Do not advance during a stall.
    m.stepDistance = speed*dt;
    if (k.kind && moving && speed > 0 && m.path && isFinite(m.path.yaw)) {
      var arc = Math.abs(k.yaw - m.path.yaw);
      if (arc < .4) m.stepDistance = Math.max(m.stepDistance, .34*arc);
    }
    var rate = dt ? m.stepDistance/dt : speed;
    render(k, m, t, stand, rate * k.catWalkAction.getClip().duration / stride, dt, undefined, strength);
    // The gameplay footprint still switches at the original movement boundary.
    k.catWalkWeight = moving ? 1 : 0;
    k.catWalkActive = moving;
    if (window.GardenCatFur && window.GardenCatFur.sampleFrame && dt > 0 && k === firstSampledCat(k)) {
      window.GardenCatFur.sampleFrame(dt);
    }
    return true;
  }
  var _sampleTick = -1;
  function firstSampledCat(k) {
    var m = k.catMotion;
    if (!m || m.time === _sampleTick) return null;
    _sampleTick = m.time;
    return k;
  }

  function reset(k) {
    var m = k.catMotion;
    if (!m) return;
    m.progress = 0; m.path = null;
    k.catDrive = k.catBank = k.catLookYaw = k.catLookPitch = k.catStillTime = 0;
    k.catWalkActive = false; k.catWalkWeight = 0;
    render(k, m, m.time || 0, 0, 0, 0, undefined, strength);
  }

  // Cinematic seeks provide both endpoints and the distance absolutely. The
  // resulting gait, face and posture are independent of the previous frame.
  function seek(k, t, stand, cycle, amount) {
    var m = motionOf(k);
    if (!m) return;
    render(k, m, t, stand, 0, 0, cycle, amount === undefined ? strength : amount);
    k.catWalkActive = m.running;
    k.catWalkWeight = stand;
  }

  // Resident decorative cat: sleeps with eyes shut when unpetted (cat.k = 0),
  // wakes with open eyes, lifted head and lively tail when petted (cat.k -> 1).
  function ambient(cat, t) {
    if (!cat || !cat.catModel) return false;
    var m = motionOf(cat);
    if (!m) return false;
    var awake = Math.max(0, Math.min(1, cat.k || 0)), sleep = 1 - awake;
    var sample = P.sample(t, 1.7);
    restoreSeat(m);
    var g = { play: awake * .55, curl: sleep, lid: 0 };
    if (window.GardenCatActions) window.GardenCatActions.overlay(cat, t, g);
    P.seat(m.pose, sample, strength * (.15 + .85 * awake), strength * (.5 + .5 * awake), g);
    P.blend(m.pose, 0);
    P.blink(m.pose, Math.max(sample.blink, g.lid, P.smooth(.08, .9, sleep)));
    return true;
  }

  window.GardenCatMotion = { step: step, track: track, expression: expression, strength: strength, reset: reset, seek: seek, ambient: ambient };
})(window);

/* cat-shade.js — Dynamic single-draw-call contact shadows for cats and yarn balls (Three.js r128, ES5).
 *
 * Each chapter / cutscene owns one batched RGBA-vertex-color quad mesh attached to its island ground
 * group (never under a cat root, so raycasting, bounding boxes and bounds() probes stay untouched).
 * Capacity: 12 cats (up to 5 quads each: 1 body + 4 paws, or 1 body + 2 front paws + 1 merged hip
 * when seated) + 12 yarn balls (1 quad each) = 72 quads / 144 triangles max.
 */
(function (window, document) {
  'use strict';

  var T = window.THREE;
  var MAX_QUADS = 72;
  var Y_BIAS = 0.0035;
  var REF_HEIGHT = 0.708 * 1.3;
  var PAW_ORDER = ['FrontPawL', 'FrontPawR', 'RearPawL', 'RearPawR'];

  var plateauTex = null;
  var pawCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var byTag = {};

  // Reusable scratch objects (zero per-frame allocations)
  var matCat = null, vecA = null, vecB = null, vecRest = null, chain = [];

  function ensureScratch() {
    if (!matCat && T) {
      matCat = new T.Matrix4();
      vecA = new T.Vector3();
      vecB = new T.Vector3();
      vecRest = new T.Vector3();
    }
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smooth(lo, hi, x) {
    var u = clamp((x - lo) / (hi - lo), 0, 1);
    return u * u * (3 - 2 * u);
  }
  function pawFade(lift) {
    if (lift <= 0.002) return 1;
    if (lift >= 0.025) return 0;
    return 1 - smooth(0.002, 0.025, lift);
  }
  function sampleGroundY(groundY, x, z) {
    return typeof groundY === 'function' ? groundY(x, z) : groundY;
  }

  /* ---- Dedicated 64x64 flat-top radial gradient texture (never reuse glowTex) ---- */
  function getTexture() {
    if (plateauTex) return plateauTex;
    var cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    var g = cv.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0.0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.92)');
    gr.addColorStop(0.60, 'rgba(255,255,255,0.50)');
    gr.addColorStop(0.82, 'rgba(255,255,255,0.13)');
    gr.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    plateauTex = new T.CanvasTexture(cv);
    return plateauTex;
  }

  /* ---- Cache the 4 paw sole centroids once per GLB template geometry ---- */
  function getPawData(pose) {
    if (!pose || !pose.parts || !pose.parts.length) return null;
    var part = null, i;
    for (i = 0; i < pose.parts.length; i++) {
      var p = pose.parts[i];
      if (p && p.isSkinnedMesh && p.geometry && p.geometry.attributes &&
          p.geometry.attributes.l2SeatPosition && p.geometry.attributes.skinIndex && p.skeleton) {
        part = p;
        break;
      }
    }
    if (!part) return null;
    if (pawCache) {
      var cached = pawCache.get(part.geometry);
      if (cached) return cached;
    }

    var geo = part.geometry, pos = geo.attributes.position, seat = geo.attributes.l2SeatPosition;
    var si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, idx = geo.index;
    var bones = part.skeleton.bones, invs = part.skeleton.boneInverses;
    var buckets = { FrontPawL: [], FrontPawR: [], RearPawL: [], RearPawR: [] };
    var boneIdx = {};
    for (i = 0; i < bones.length; i++) {
      var bKey = bones[i].name.replace(/[^a-zA-Z]/g, '');
      if (buckets[bKey]) boneIdx[bKey] = i;
    }

    var seen = new Uint8Array(pos.count);
    var total = idx ? idx.count : pos.count;
    for (i = 0; i < total; i++) {
      var v = idx ? idx.getX(i) : i;
      if (seen[v]) continue;
      seen[v] = 1;
      for (var c = 0; c < 4; c++) {
        var w = c === 0 ? sw.getX(v) : c === 1 ? sw.getY(v) : c === 2 ? sw.getZ(v) : sw.getW(v);
        if (w <= 0.98) continue;
        var bi = c === 0 ? si.getX(v) : c === 1 ? si.getY(v) : c === 2 ? si.getZ(v) : si.getW(v);
        var bk = bones[bi] && bones[bi].name.replace(/[^a-zA-Z]/g, '');
        if (buckets[bk]) {
          buckets[bk].push({ v: v, y: pos.getY(v) });
          break;
        }
      }
    }

    ensureScratch();
    var result = [];
    for (i = 0; i < PAW_ORDER.length; i++) {
      var name = PAW_ORDER[i], list = buckets[name];
      if (!list.length || boneIdx[name] === undefined) return null;
      list.sort(function (a, b) { return a.y - b.y; });
      var take = Math.min(8, list.length);
      var sx = 0, sy = 0, sz = 0, px = 0, py = 0, pz = 0;
      for (var j = 0; j < take; j++) {
        var vi = list[j].v;
        sx += seat.getX(vi); sy += seat.getY(vi); sz += seat.getZ(vi);
        px += pos.getX(vi); py += pos.getY(vi); pz += pos.getZ(vi);
      }
      sx /= take; sy /= take; sz /= take;
      px /= take; py /= take; pz /= take;
      vecA.set(px, py, pz).applyMatrix4(invs[boneIdx[name]]);
      var lead = (2 * smooth(-0.06, 0.115, sz) - 1) * (1 - smooth(0.25, 0.42, sy));
      result.push({
        name: name,
        front: i < 2,
        side: i % 2 === 0 ? -1 : 1,
        sx: sx, sy: sy, sz: sz,
        restY: py,
        bx: vecA.x, by: vecA.y, bz: vecA.z,
        lead: lead
      });
    }
    if (pawCache) pawCache.set(part.geometry, result);
    return result;
  }

  /* ---- Compose local matrix from leaf node up to rootObj (island space) ---- */
  function composeToRoot(leaf, rootObj, outMat) {
    chain.length = 0;
    var cur = leaf;
    while (cur) {
      chain.push(cur);
      if (cur === rootObj) break;
      cur = cur.parent;
    }
    outMat.identity();
    for (var i = chain.length - 1; i >= 0; i--) {
      chain[i].updateMatrix();
      outMat.multiply(chain[i].matrix);
    }
  }

  /* ---- Evaluate one GLB paw sole in island space, matching GardenCatPose + skinning ---- */
  function evalGlbPaw(paw, pose, stand, mat, out) {
    var rx = paw.sx, ry = paw.sy, rz = paw.sz;
    if (stand < 1 && paw.front) {
      var uPaws = pose.uPaws && pose.uPaws.value;
      var uMotion = pose.uMotion && pose.uMotion.value;
      var swing = uPaws ? (paw.side < 0 ? uPaws.x : uPaws.y) : 0;
      if (swing > 0) {
        var dy = ry - 0.174, dz = rz - 0.115, sn = Math.sin(swing), cs = Math.cos(swing);
        ry = 0.174 + cs * dy + sn * (dz + 0.016);
        rz = 0.115 - sn * dy + cs * dz;
      }
      rz += (uPaws ? uPaws.z : 0) + Math.max(0, paw.side * (uMotion ? uMotion.y : 0));
    }
    if (stand > 0) {
      var bone = pose.bones && pose.bones[paw.name];
      if (bone) {
        vecB.set(paw.bx * bone.scale.x, paw.by * bone.scale.y, paw.bz * bone.scale.z)
          .applyQuaternion(bone.quaternion)
          .add(bone.position);
      } else {
        vecB.set(rx, ry, rz);
      }
    }
    if (stand <= 0) {
      out.set(rx, ry, rz);
    } else if (stand >= 1) {
      out.copy(vecB);
    } else {
      var w = stand + 0.52 * stand * (1 - stand) * paw.lead;
      out.set(rx + (vecB.x - rx) * w, ry + (vecB.y - ry) * w, rz + (vecB.z - rz) * w);
    }
    out.applyMatrix4(mat);
    return out;
  }

  function create(parent, color, opts) {
    if (!T || !parent) return null;
    ensureScratch();
    opts = opts || {};

    var pos = new Float32Array(MAX_QUADS * 4 * 3);
    var uv = new Float32Array(MAX_QUADS * 4 * 2);
    var col = new Float32Array(MAX_QUADS * 4 * 4);
    var idx = new Uint16Array(MAX_QUADS * 6);

    for (var q = 0; q < MAX_QUADS; q++) {
      var uo = q * 8;
      uv[uo]     = 0; uv[uo + 1] = 0;
      uv[uo + 2] = 1; uv[uo + 3] = 0;
      uv[uo + 4] = 1; uv[uo + 5] = 1;
      uv[uo + 6] = 0; uv[uo + 7] = 1;

      var co = q * 16;
      for (var v = 0; v < 4; v++) {
        col[co + v * 4]     = 1;
        col[co + v * 4 + 1] = 1;
        col[co + v * 4 + 2] = 1;
        col[co + v * 4 + 3] = 0;
      }

      var io = q * 6, vo = q * 4;
      idx[io]     = vo;
      idx[io + 1] = vo + 2;
      idx[io + 2] = vo + 1;
      idx[io + 3] = vo;
      idx[io + 4] = vo + 3;
      idx[io + 5] = vo + 2;
    }

    var geo = new T.BufferGeometry();
    var posAttr = new T.BufferAttribute(pos, 3);
    var uvAttr = new T.BufferAttribute(uv, 2);
    var colAttr = new T.BufferAttribute(col, 4);
    if (T.DynamicDrawUsage !== undefined) {
      if (posAttr.setUsage) posAttr.setUsage(T.DynamicDrawUsage);
      if (colAttr.setUsage) colAttr.setUsage(T.DynamicDrawUsage);
    }
    geo.setAttribute('position', posAttr);
    geo.setAttribute('uv', uvAttr);
    geo.setAttribute('color', colAttr);
    geo.setIndex(new T.BufferAttribute(idx, 1));
    geo.setDrawRange(0, 0);

    var mat = new T.MeshBasicMaterial({
      color: color !== undefined ? color : 0x2f3b52,
      map: getTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    var mesh = new T.Mesh(geo, mat);
    mesh.name = opts.name || 'cat-contact-shade';
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    mesh.visible = false;
    parent.add(mesh);

    var count = 0;

    function pushQuad(x, y, z, yaw, hw, hl, alpha) {
      if (count >= MAX_QUADS || alpha <= 0.004 || hw <= 0 || hl <= 0) return;
      var cs = Math.cos(yaw), sn = Math.sin(yaw);
      var po = count * 12, co = count * 16;

      // (-1, -1)
      pos[po]     = x - hw * cs - hl * sn; pos[po + 1]  = y; pos[po + 2]  = z + hw * sn - hl * cs;
      // (+1, -1)
      pos[po + 3] = x + hw * cs - hl * sn; pos[po + 4]  = y; pos[po + 5]  = z - hw * sn - hl * cs;
      // (+1, +1)
      pos[po + 6] = x + hw * cs + hl * sn; pos[po + 7]  = y; pos[po + 8]  = z - hw * sn + hl * cs;
      // (-1, +1)
      pos[po + 9] = x - hw * cs + hl * sn; pos[po + 10] = y; pos[po + 11] = z + hw * sn + hl * cs;

      col[co + 3] = alpha;
      col[co + 7] = alpha;
      col[co + 11] = alpha;
      col[co + 15] = alpha;
      count++;
    }

    function begin() {
      count = 0;
    }

    function end() {
      geo.setDrawRange(0, count * 6);
      mesh.visible = count > 0;
      if (count > 0) {
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
      }
    }

    function hide() {
      count = 0;
      geo.setDrawRange(0, 0);
      mesh.visible = false;
    }

    function addCat(rootObj, owner, groundY, catOpts) {
      if (!rootObj || !rootObj.visible) return;
      if (owner && owner.dead) return;
      catOpts = catOpts || {};

      var fadeAlpha = catOpts.fade !== undefined ? clamp(catOpts.fade, 0, 1)
        : (owner && owner.fade !== undefined ? clamp(owner.fade, 0, 1) : 1);
      if (fadeAlpha <= 0.01) return;

      var rx = rootObj.position.x, rz = rootObj.position.z;
      var gy = sampleGroundY(groundY, rx, rz);
      var airY = catOpts.airY !== undefined ? Math.max(0, catOpts.airY)
        : (owner && typeof owner.y === 'number' ? Math.max(0, owner.y)
          : Math.max(0, rootObj.position.y - gy));
      var air = clamp(airY / 0.25, 0, 1);
      var airSpread = 1 + 0.15 * air;
      var airFade = 1 - 0.70 * air;

      var pose = owner && owner.catPose;
      var pawData = pose ? getPawData(pose) : null;

      if (pose && pawData && owner.catModel) {
        composeToRoot(owner.catModel, rootObj, matCat);
        var stand = pose.stand ? clamp(pose.stand.value, 0, 1) : clamp(owner.catStand || 0, 0, 1);
        var yaw = Math.atan2(matCat.elements[8], matCat.elements[10]);
        var s = owner.catHeight ? (owner.catHeight * (rootObj.scale.x || 1)) / REF_HEIGHT
          : (catOpts.scale !== undefined ? catOpts.scale : (rootObj.scale.x || owner.size || 1) / 1.3);

        // 1. Body contact shadow
        vecA.set(0.02 * (1 - stand), 0, 0.02).applyMatrix4(matCat);
        var bgy = sampleGroundY(groundY, vecA.x, vecA.z);
        pushQuad(
          vecA.x, bgy + Y_BIAS, vecA.z, yaw,
          (0.43 - 0.09 * stand) * s * airSpread,
          (0.42 + 0.14 * stand) * s * airSpread,
          (0.52 - 0.06 * stand) * airFade * fadeAlpha
        );

        // Rest vertical offset of sole centroid relative to rootObj.position.y
        vecRest.set(0, pawData[0].restY, 0).applyMatrix4(matCat);
        var restOffset = vecRest.y - rootObj.position.y;

        // 2. Front paws (always tracked accurately, fade out when lifted > 0.025)
        for (var p = 0; p < 2; p++) {
          evalGlbPaw(pawData[p], pose, stand, matCat, vecA);
          var pgy = sampleGroundY(groundY, vecA.x, vecA.z);
          var lift = Math.max(0, (vecA.y - pgy) - restOffset);
          var pf = pawFade(lift);
          if (pf > 0.01) {
            pushQuad(vecA.x, pgy + Y_BIAS, vecA.z, yaw, 0.085 * s, 0.10 * s, 0.55 * pf * fadeAlpha);
          }
        }

        // 3. Rear: merged hip shadow when sitting, or two individual rear paw shadows when standing
        if (stand < 0.55) {
          var hipFade = 1 - smooth(0.05, 0.55, stand);
          vecA.set(0.01, 0, -0.05).applyMatrix4(matCat);
          var hgy = sampleGroundY(groundY, vecA.x, vecA.z);
          pushQuad(vecA.x, hgy + Y_BIAS, vecA.z, yaw, 0.20 * s * airSpread, 0.24 * s * airSpread, 0.33 * hipFade * airFade * fadeAlpha);
        } else {
          for (var rp = 2; rp < 4; rp++) {
            evalGlbPaw(pawData[rp], pose, stand, matCat, vecA);
            var rgy = sampleGroundY(groundY, vecA.x, vecA.z);
            var rlift = Math.max(0, (vecA.y - rgy) - restOffset);
            var rpf = pawFade(rlift);
            if (rpf > 0.01) {
              pushQuad(vecA.x, rgy + Y_BIAS, vecA.z, yaw, 0.085 * s, 0.10 * s, 0.55 * rpf * fadeAlpha);
            }
          }
        }
        return;
      }

      // Procedural kittens (white / glow) with articulated legs
      if (owner && owner.legs && owner.legs.length === 4 && owner.inner) {
        composeToRoot(owner.inner, rootObj, matCat);
        var pStand = clamp(owner.catStand || 0, 0, 1);
        var pYaw = rootObj.rotation.y;
        var ps = catOpts.scale !== undefined ? catOpts.scale : (rootObj.scale.x || owner.size || 1) / 1.3;
        var spread = airSpread * (1 + .22 * clamp(owner.curl || 0, 0, 1));
        pushQuad(
          rx, gy + Y_BIAS, rz, pYaw,
          (0.43 - 0.09 * pStand) * ps * spread,
          (0.42 + 0.14 * pStand) * ps * spread,
          (0.52 - 0.06 * pStand) * airFade * fadeAlpha
        );
        for (var li = 0; li < 4; li++) {
          var leg = owner.legs[li];
          leg.updateMatrix();
          vecA.set(0, -0.16, 0).applyMatrix4(leg.matrix).applyMatrix4(matCat);
          var lgy = sampleGroundY(groundY, vecA.x, vecA.z);
          var llift = Math.max(0, vecA.y - lgy);
          var lpf = pawFade(llift);
          if (lpf > 0.01) {
            pushQuad(vecA.x, lgy + Y_BIAS, vecA.z, pYaw, 0.085 * ps, 0.10 * ps, 0.55 * lpf * fadeAlpha);
          }
        }
        return;
      }

      // Lightweight fallback / pre-GLB stand-in (single body contact shadow)
      var fYaw = rootObj.rotation.y + (catOpts.yawOffset || 0);
      var fs = catOpts.scale !== undefined ? catOpts.scale : (rootObj.scale.x || (owner && owner.size) || 1) / 1.3;
      pushQuad(rx, gy + Y_BIAS, rz, fYaw, 0.43 * fs * airSpread, 0.42 * fs * airSpread, 0.52 * airFade * fadeAlpha);
    }

    function addYarn(yarnObj, groundY) {
      if (!yarnObj || !yarnObj.visible) return;
      var sc = yarnObj.scale ? yarnObj.scale.x : 1;
      if (sc <= 0.02) return;
      var yx = yarnObj.position.x, yz = yarnObj.position.z;
      var gy = sampleGroundY(groundY, yx, yz);
      var lift = Math.max(0, yarnObj.position.y - (gy + 0.11 * sc));
      var air = clamp(lift / 1.3, 0, 1);
      var r = 0.15 * sc * (1 + 0.35 * air);
      var alpha = 0.44 * sc * (1 - 0.72 * air);
      pushQuad(yx, gy + Y_BIAS, yz, 0, r, r, alpha);
    }

    function dispose() {
      if (opts.tag && byTag[opts.tag] === inst) delete byTag[opts.tag];
      if (mesh.parent) mesh.parent.remove(mesh);
      geo.dispose();
      mat.dispose();
    }

    var inst = {
      mesh: mesh,
      begin: begin,
      end: end,
      hide: hide,
      addCat: addCat,
      addYarn: addYarn,
      dispose: dispose,
      count: function () { return count; }
    };
    if (opts.tag) byTag[opts.tag] = inst;
    return inst;
  }

  function hideTag(tag) {
    if (tag && byTag[tag]) byTag[tag].hide();
  }

  function hideAll() {
    for (var k in byTag) {
      if (Object.prototype.hasOwnProperty.call(byTag, k) && byTag[k]) byTag[k].hide();
    }
  }

  window.GardenCatShade = {
    create: create,
    hide: hideTag,
    hideAll: hideAll,
    MAX_QUADS: MAX_QUADS,
    Y_BIAS: Y_BIAS
  };
})(window, document);

/* Cat gestures. The film sampler has no clock or actor state. Only L2
 * events reserve the shared action slot, never a render or a seek. */
(function (window) {
  'use strict';
  var P = window.GardenCatPose, pulse = P.pulse;
  var RETRACT = .12;
  var lengths = { A1: 1.4, A2: 2.1, A3: 3.2, A4: 2, A5: 1, A6: 4, A7: .6 };
  var standing = { B1: 1.25, B2: 1.1, B3: 1.5, B4: 2.1, B5: 1.5, B6: 1 };
  var preferences = {
    orange: ['A2', 'A4', 'A6'],
    calico: ['A3', 'A1', 'sniff'],
    black: ['A1', 'A5', 'nose-boop', 'B1'],
    tabby: ['pounce', 'A7', 'ball-tap', 'B2']
  };
  var names = { B3:'pounce', B4:'sniff', B5:'nose-boop' };
  function weight(coat, kind) {
    return preferences[coat] && preferences[coat].indexOf(names[kind] || kind) >= 0 ? 2 : 1;
  }
  function noise(slot, phase) {
    var v = Math.sin(slot * 46.37 + phase * 17.61) * 43758.5453;
    return v - Math.floor(v);
  }
  // Choose once on reaching the toy. Either alternate continuously (LRLR)
  // or swap the lead paw between pairs (LRRL). Both keep the same contacts.
  function alternateTaps(k, t) {
    var w = weight(k.kind.id, 'ball-tap');
    return noise(Math.floor(t*60), k.phase) * (w + 1) < w;
  }

  function vigorous(kind) { return kind === 'A7' || kind === 'B2' || kind === 'B3'; }
  function shake(u, delay, sign) {
    var v = u - delay;
    return sign * Math.sin(8*Math.PI*v) * pulse(v, 0, .12, .51, .74);
  }

  // Angles are radians. Positive pitch looks down, negative X is the left
  // forepaw. The fixed channel set also makes interrupted poses easy to fade.
  function evalAction(kind, startTime, duration, side, seed, now, opts) {
    var g = { yaw:0, pitch:0, roll:0, earL:0, earR:0, left:0, right:0,
      lid:0, stretch:0, breath:0, tailTip:0, coil:0, groom:0, fold:0,
      neck:0, chest:0, spine:0, pelvis:0, stance:0, wiggle:0, air:0,
      reachForward:0, sniff:0, bat:0, rustle:0, boop:0, trot:0 };
    var t = now - startTime, u = t / duration, reduced = opts && opts.reduced;
    if (t < 0 || t >= duration || duration <= 0 || (reduced && vigorous(kind))) return g;
    var sign = side < 0 ? -1 : 1, near = sign < 0 ? 'earL' : 'earR';
    var hold, beat, paw;
    switch (kind) {
      case 'A1': // Hear it with one ear before following with the face.
        g[near] = -sign * .39 * pulse(u, 0, .09, .41, .77);
        hold = pulse(u, .10, .35, .72, 1);
        g.yaw = sign * .31 * hold;
        g.roll = -sign * .18 * pulse(u, .18, .42, .71, .96);
        g.pitch = -.08 * hold;
        g.lid = .94 * pulse(u, .49, .64, .69, .88);
        break;
      case 'A2': // Both pads stay down as the sternum sinks between them.
        g.stretch = pulse(u, 0, .36, .61, 1);
        g.pitch = .22 * pulse(u, .03, .34, .50, .85);
        g.lid = .99 * pulse(u, .09, .32, .67, .92);
        g.tailTip = .72 * pulse(u, .20, .53, .72, 1);
        break;
      case 'A3': // Let the haunch settle before the paw comes up.
        hold = pulse(u, .16, .32, .76, .92);
        beat = pulse(u, .29, .39, .42, .54) + pulse(u, .55, .66, .69, .81);
        g[sign < 0 ? 'left' : 'right'] = 1.26 * hold + .12 * beat;
        g.groom = beat;
        g.coil = .48 * hold + .24 * beat;
        g.yaw = sign * .23 * hold;
        g.roll = -sign * .14 * hold;
        g.pitch = .14 * hold + .27 * beat;
        g.lid = .46 * hold + .5 * beat;
        break;
      case 'A4': // Four separate beats, including a double-support interval.
        beat = (u - .06) / .22;
        if (beat >= 0 && beat < 4) {
          paw = (Math.floor(beat) % 2 ? -sign : sign);
          var lift = pulse(beat % 1, 0, .36, .48, .90);
          g[paw < 0 ? 'left' : 'right'] = .38 * lift;
          g.roll = paw * .068 * lift;
          g.coil = .13 * pulse(beat % 1, .45, .80, .86, 1);
        }
        g.lid = .73 * pulse(u, 0, .19, .81, 1);
        break;
      case 'A5':
        hold = pulse(u, 0, .39, .55, .95);
        g.roll = sign * .25 * hold;
        g.yaw = -sign * .16 * hold;
        g.lid = .99 * pulse(u, .08, .45, .56, .91);
        g.tailTip = -sign * .86 * pulse(u, .08, .44, .49, 1);
        break;
      case 'A6':
        hold = pulse(t, 0, 1.55, duration - .64, duration);
        g.breath = 1.16 * Math.sin(1.42*t + seed) * hold;
        g.pitch = .34 * hold;
        g.roll = sign * .092 * hold;
        g.coil = .34 * hold;
        g.lid = .99 * pulse(t, .26, 1.32, duration - .42, duration);
        break;
      case 'A7':
        hold = pulse(u, 0, .19, .66, 1);
        g.yaw = sign * .16 * Math.sin(5*Math.PI*u) * hold;
        g.roll = sign * .066 * Math.sin(5*Math.PI*u - .44) * hold;
        g.earL = g.earR = sign * .28 * Math.sin(5*Math.PI*u - 1.04) * hold;
        break;
      case 'B1': // Turn the near pinna first. A sharp landing pins both back.
        g[near] = -sign * (.47*pulse(u, 0, .08, .25, .53) + .16*pulse(u, .68, .73, .74, .86));
        g.yaw = sign * .21*pulse(u, .10, .32, .62, 1);
        if (!opts || opts.startled !== false) {
          hold = pulse(u, .19, .31, .46, .78);
          g.earL += .62*hold; g.earR -= .62*hold;
          g.fold = .72*hold;
        }
        break;
      case 'B2': // A travelling wave, with the tail finishing after the hips.
        g.stance = pulse(u, 0, .18, .81, 1);
        g.roll = .24*shake(u, 0, sign);
        g.yaw = .14*shake(u, .018, sign);
        g.neck = .17*shake(u, .04, sign);
        g.chest = .13*shake(u, .08, sign);
        g.spine = .12*shake(u, .12, sign);
        g.pelvis = .10*shake(u, .17, sign);
        g.tailTip = .82*shake(u, .25, sign);
        g.earL = g.earR = .21*shake(u, .06, sign);
        g.lid = .88*pulse(u, 0, .12, .52, .77);
        break;
      case 'B3': // Launch only after the crouch. Land before folding into Seat.
        g.stance = pulse(u, 0, .24, .79, 1);
        g.coil = pulse(u, .2, .36, .51, .58) + .54*pulse(u, .69, .74, .75, .84);
        g.wiggle = sign * Math.sin(16*Math.PI*u + seed)*pulse(u, .26, .33, .47, .54);
        var v = Math.max(0, Math.min(1, (u - .55)/.18));
        g.air = .36*v*(1-v);
        g.reachForward = pulse(u, .52, .65, .73, .88);
        g.pitch = .19*g.coil - .14*g.reachForward;
        break;
      case 'B4':
        g.stance = pulse(u, 0, .19, .81, 1);
        g.sniff = pulse(u, .17, .35, .47, .64);
        g.pitch = .58*g.sniff + .08*Math.sin(31*u)*g.sniff;
        g.bat = pulse(u, .51, .65, .68, .80);
        g.rustle = .10*sign*Math.sin((u-.62)*39)*pulse(u, .62, .66, .70, .92);
        g[sign < 0 ? 'left' : 'right'] = .89*g.bat;
        g.roll = -.09*sign*g.bat;
        break;
      case 'B5':
        g.stance = pulse(u, 0, .22, .78, 1);
        g.boop = pulse(u, .21, .46, .61, .81);
        g.lid = .89*pulse(u, .42, .54, .62, .75);
        g.reachForward = .65*g.boop;
        break;
      case 'B6':
        g.trot = pulse(u, 0, .18, .82, 1);
        break;
    }
    if (reduced) for (var key in g) g[key] *= .3;
    return g;
  }

  var records, current, pairs, brushed;
  function releaseBush() {
    if (brushed) brushed.target.bush.rotation.z = 0;
    brushed = null;
  }
  function reset() {
    releaseBush();
    records = new WeakMap();
    pairs = new WeakMap();
    current = null;
  }
  reset();

  function reduced() {
    return window.GardenCatMotion.strength < 1;
  }
  function busy(t) {
    return current && !current.owner.dead && t < current.end;
  }
  function begin(k, kind, t, duration, side, seed) {
    var a = { owner:k, kind:kind, startTime:t, duration:duration, side:side, seed:seed,
      end:t + duration, nextAt:t + 8 + 6*noise(seed, 21) };
    // Reserve the wake-up too. Another cat can reach chooseNext on the
    // same tick, before the sleeping actor gets its turn.
    if (kind === 'A6') a.end += lengths.A2;
    current = a;
    records.set(k, a);
    return a;
  }

  // Select among actions which fit this particular window. External cues
  // request one kind and still respect all the ambient scheduling limits.
  function schedule(k, t, requested, side, options) {
    if (standing[requested]) return scheduleStanding(k, t, requested, side, options);
    var hide = k.state === 'hide' && k.arrived, room = k.timer, last = records.get(k);
    if (busy(t) || k.dead || (!hide && k.state !== 'idle') || (last && t < last.nextAt)) return;
    var seed = noise(Math.floor(t*60), (k.phase || 0) + 3), choices = [], count = 0;
    for (var kind in lengths) {
      // The groom's first lift is already past the .49s sit transition.
      // Kneading starts sooner, so leave room for the last Walk paw to land.
      var delay = kind === 'A4' && k.catStand > 0 ? .49 : 0;
      if ((requested && requested !== kind) || (last && last.kind === kind) || room < lengths[kind] + delay) continue;
      if ((!hide && (kind === 'A3' || kind === 'A6')) || (kind === 'A7' && reduced())) continue;
      count += weight(k.kind.id, kind);
      choices.push({ kind:kind, delay:delay, limit:count });
    }
    var draw = noise(seed, 7) * count;
    for (var i = 0; i < choices.length; i++) {
      if (draw >= choices[i].limit) continue;
      kind = choices[i].kind;
      var duration = lengths[kind];
      if (kind === 'A1') duration += Math.min(.8, room - duration) * noise(seed, 11);
      if (kind === 'A6') duration = room;
      return begin(k, kind, t + choices[i].delay, duration, side || (noise(seed, 5) < .5 ? -1 : 1), seed);
    }
  }

  function ready(k, t, kind) {
    var last = records.get(k);
    return !k.dead && (!last || (last.kind !== kind && t >= last.nextAt));
  }
  function bearing(k, p) {
    var a = Math.atan2(p.x-k.x, p.z-k.z) - k.yaw;
    return Math.atan2(Math.sin(a), Math.cos(a));
  }
  function scale(k) { return k.size * (k.catWalkScale || 1); }
  function nose(k) {
    return k.catModel ? (k.kind.id === 'black' ? .56726 : .56134) : .327;
  }
  function blossom(k) {
    var petals = window.__kittens.blossoms, sc = scale(k), best, score = Infinity;
    for (var i = 0; i < petals.length; i++) {
      var p = petals[i], d = Math.hypot(p.x-k.x, p.z-k.z)/sc;
      if (d < nose(k)-.15 || d > nose(k)+.10 || p.y/sc > .41) continue;
      var angle = bearing(k,p), cost = Math.abs(angle) + Math.abs(d-nose(k));
      if (Math.abs(angle) > .72 || cost >= score) continue;
      score = cost;
      best = { angle:angle, z:d, y:p.y/sc, bush:p.bush };
    }
    return best;
  }
  // Keep the original roots, heading, timers and collision radii. Two idle
  // actors can meet within neck reach by rising and leaning to one point.
  function pair(k, t, partner) {
    var cats = window.__kittens.list, seen = pairs.get(k), best, score = Infinity;
    for (var i = 0; i < cats.length; i++) {
      var p = cats[i];
      if (p === k || (partner && partner !== p) || p.state !== 'idle' || p.moving ||
          p.fade < 1 || p.timer < standing.B5 || !ready(p,t,'B5') || (seen && t < seen.get(p))) continue;
      var d = Math.hypot(p.x-k.x,p.z-k.z), a = scale(k), b = scale(p);
      var gap = d - nose(k)*a - nose(p)*b;
      // The black coat will lean farther to greet a neighbour. Double
      // the eligible distance window whether it initiates or responds.
      var preference = Math.max(weight(k.kind.id,'B5'), weight(p.kind.id,'B5'));
      if (gap < -.02 || gap > .10*preference-.02) continue;
      var left = bearing(k,p), right = bearing(p,k);
      var cost = Math.max(Math.abs(left),Math.abs(right));
      if (cost > .70 || cost / weight(p.kind.id,'B5') >= score) continue;
      score = cost / weight(p.kind.id,'B5');
      var h = ((k.catModel ? .498 : .412)*a + (p.catModel ? .498 : .412)*b)/2;
      best = { cat:p, first:{ angle:left, z:nose(k)+gap/(2*a), y:h/a },
        second:{ angle:right, z:nose(p)+gap/(2*b), y:h/b } };
    }
    return best;
  }
  function remember(k, other, t) {
    var times = pairs.get(k);
    if (!times) pairs.set(k, times = new WeakMap());
    times.set(other, t+20);
  }
  function scheduleStanding(k, t, kind, side, options) {
    if (busy(t) || !ready(k,t,kind) || (vigorous(kind) && reduced())) return;
    var seed = noise(Math.floor(t*60), (k.phase || 0) + 3);
    var duration = standing[kind], target, match;
    if (kind === 'B1' || kind === 'B2' || kind === 'B6') {
      if (!(k.catStand > .5) || !(k.state === 'idle' || k.state === 'roam' || k.state === 'hide')) return;
    } else {
      if (k.timer < duration || (k.state !== 'idle' && !(kind === 'B4' && k.state === 'hide' && k.arrived))) return;
      if (kind === 'B4') {
        target = blossom(k);
        if (!target) return;
        side = Math.sign(target.angle);
      }
      if (kind === 'B5') {
        if (k.moving || k.fade < 1) return;
        match = pair(k,t,options && options.partner);
        if (!match) return;
        target = match.first;
      }
    }
    var a = begin(k,kind,t,duration,side || (seed < .5 ? -1 : 1),seed);
    if (kind === 'B1') a.startled = !options || options.startled !== false;
    if (target) a.target = target;
    if (match) {
      a.partner = match.cat; a.otherTarget = match.second;
      records.set(a.partner, a);
      remember(k,a.partner,t); remember(a.partner,k,t);
    }
    return a;
  }
  // Only at the existing decision/arrival edges, never in the pose loop.
  function interact(k, t) {
    if (busy(t) || k.fade < 1) return;
    var a = scheduleStanding(k,t,'B5');
    if (a) return a;
    if (noise(Math.floor(t*60),k.phase+32) < .5*weight(k.kind.id,'B4')) return scheduleStanding(k,t,'B4');
  }
  function idleHopShare(k, t, side) {
    if (noise(Math.floor(t*60),k.phase+33) < .36*weight(k.kind.id,'B3')) {
      var a = scheduleStanding(k,t,'B3',side);
      if (a) return a;
    }
    return interact(k,t) || schedule(k,t,null,side);
  }

  function wake(k, t) {
    var a = records.get(k);
    if (!a || a !== current || a.kind !== 'A6' || a.cut !== undefined) return;
    return begin(k, 'A2', t, lengths.A2, a.side, a.seed);
  }
  function interrupt(k, t) {
    if (!busy(t) || (current.owner !== k && current.partner !== k) || current.cut !== undefined) return;
    current.cut = t;
    current.end = t < current.startTime ? Math.min(current.startTime, t + RETRACT) : t + RETRACT;
  }

  // A deliberate pet takes priority over the ambient cooldown. Wait for
  // the outgoing paw to land, even when petting a different cat mid-beat.
  function pet(cat, t, first) {
    var last = records.get(cat);
    var kind = first ? 'A2' : last && last.kind === 'A4' ? 'A5' : 'A4';
    if (busy(t)) interrupt(current.owner, t);
    var start = busy(t) ? current.end : t;
    var a = begin(cat, kind, start, lengths[kind], last ? -last.side : 1, 1.7);
    // Rapid taps may replace a gesture that is still waiting to start.
    // Retain just the retracting pose, never a chain of previous pets.
    if (last && t < last.end) {
      a.previous = t < last.startTime ? last.previous : last;
      if (a.previous) delete a.previous.previous;
    }
    return a;
  }

  function cue(kind, t, x, z, startled) {
    var kt = window.__kittens;
    if (!kt || kt.state().level !== 2 || busy(t) || (window.__l2Cutscene && window.__l2Cutscene.staged())) return;
    var cats = kt.list.filter(function (k) {
      return !k.dead && k.fade >= .3 && (k.state === 'idle' || k.state === 'hide' ||
        k.state === 'roam' && k.catStand > .5);
    });
    function distance(k) { return Math.hypot(k.x-x, k.z-z); }
    var upright = kind === 'A7' || kind === 'B2' ? 'B2' : 'B1';
    function priority(k) {
      var d = x === undefined ? 1 : distance(k);
      return k.catStand > .5 ? d/weight(k.kind.id,upright) : 100+d;
    }
    cats.sort(function (a,b) { return priority(a)-priority(b); });
    for (var i = 0; i < cats.length; i++) {
      var k = cats[i], side = x === undefined ? 0 : Math.sign((x-k.x)*Math.cos(k.yaw) - (z-k.z)*Math.sin(k.yaw));
      if (k.catStand > .5) {
        if (scheduleStanding(k,t,upright,side,{startled:!!startled})) return;
      } else if (!k.moving && !standing[kind] && schedule(k, t, kind, side)) return;
    }
  }

  // Film records are immutable inputs. Sampling a timeline never takes a
  // gameplay reservation, advances a cursor, or changes the actor's clock.
  function activeAt(a, t) {
    if (!a) return;
    if (Array.isArray(a)) {
      for (var i = 0; i < a.length; i++) {
        var cue = activeAt(a[i], t);
        if (cue) return cue;
      }
      return;
    }
    var duration = a.duration === undefined ? lengths[a.kind] || standing[a.kind] : a.duration;
    if (t >= a.startTime && t < a.startTime + duration && (a.end === undefined || t < a.end)) return a;
  }
  function evaluate(a, t, opts) {
    var duration = a.duration || lengths[a.kind] || standing[a.kind];
    var cut = a.cut !== undefined && t >= a.cut;
    var g = evalAction(a.kind, a.startTime, duration, a.side, a.seed || 0, cut ? a.cut : t,
      {startled:a.startled, reduced:opts && opts.reduced});
    if (cut) {
      var fade = 1 - P.smooth(a.cut, a.end, t);
      for (var key in g) g[key] *= fade;
    }
    return g;
  }

  function sampleAt(action, t, opts) {
    var a = activeAt(action,t);
    return a && evaluate(a,t,opts);
  }

  function sample(k, t) {
    var a = k.catAction || records.get(k);
    if (a && t < a.startTime) a = a.previous;
    a = activeAt(a,t);
    if (!a || (reduced() && vigorous(a.kind))) return;
    var g = evaluate(a,t);
    if (a.target) g.target = k === a.partner ? a.otherTarget : a.target;
    return g;
  }

  // Both pose paths already apply motion strength to every channel except
  // eyelids. Scale those here so reduced motion is applied exactly once.
  function overlay(k, t, g) {
    var a = sample(k, t);
    if (!a) return g;
    g.lid = Math.max(g.lid || 0, a.lid * window.GardenCatMotion.strength);
    if (!g.left && !g.right) { g.left = a.left; g.right = a.right; }
    g.stretch = a.stretch; g.groom = a.groom;
    g.coil = (g.coil || 0) + a.coil;
    g.pitch = (g.pitch || 0) + a.pitch;
    g.yaw = (g.yaw || 0) + a.yaw;
    g.roll = (g.roll || 0) + a.roll;
    g.earL = a.earL; g.earR = a.earR;
    g.breath = a.breath; g.tailTip = a.tailTip;
    if (a.stance || a.trot || a.fold || a.neck) g.standing = a;
    g.fold = a.fold;
    g.wiggle = (g.wiggle || 0) + a.wiggle;
    g.trot = Math.max(g.trot || 0, a.trot);
    if (a.target) {
      g.yaw *= 1-a.stance;
      g.pitch -= (k.catLookPitch || 0)*a.stance;
    }
    return g;
  }

  // Only the display root turns or springs. No writes to x/z, steering,
  // navigation, walk distance, hit radii or the ordinary jump integrator.
  function poseActor(k, t) {
    var a = records.get(k);
    if (!a || !(a.target || a.kind === 'B3')) return;
    if (brushed === a) releaseBush();
    if (t >= a.end) return;
    var g = sample(k,t);
    if (!g) return;
    if (g.rustle) {
      brushed = a;
      a.target.bush.rotation.z = g.rustle*window.GardenCatMotion.strength;
    }
    if (g.air) k.root.position.y += g.air;
    if (g.target) k.root.rotation.y += g.stance*g.target.angle*window.GardenCatMotion.strength;
  }

  // The original +X-facing resident remains visible during a slow or failed
  // orange GLB load. gameplay.js restores these transforms before every pose.
  function poseResidentFallback(cat, t) {
    var g = sample(cat, t);
    if (!g) return;
    var strength = window.GardenCatMotion.strength;
    cat.body.scale.x += .17 * g.stretch * strength;
    cat.head.position.y -= (.09*g.stretch + .06*g.coil) * strength;
    cat.head.rotation.x += g.roll * strength;
    cat.head.rotation.z -= g.pitch * strength;
    cat.tail.rotation.z -= .32 * g.tailTip * strength;
    for (var i = 0; i < cat.eyes.length; i++) cat.eyes[i].scale.y *= 1 - .91*g.lid*strength;
  }

  window.GardenCatActions = {
    evalAction:evalAction, sampleAt:sampleAt, weight:weight, alternateTaps:alternateTaps,
    interact:interact, idleHopShare:idleHopShare, poseActor:poseActor,
    schedule:schedule, wake:wake, pet:pet, cue:cue,
    interrupt:interrupt, sample:sample, overlay:overlay, reset:reset, poseResidentFallback:poseResidentFallback,
    actionOf:function (k) { return records.get(k); }
  };
})(window);

/* cat-models.js — chapter-two Blender coats, with the original cats as a loading fallback.
 * Display only: movement, selection, rewards and saves remain in kittens.js.
 * Templates own geometry/materials; each actor owns its skeleton and animation mixer.
 */
(function (window) {
  'use strict';
  var T = window.THREE, cache = {}, loader = null, active = false, generation = 0, ambient = null;
  var COATS = { orange: true, calico: true, black: true, tabby: true };
  // The procedural cats were about .708 units tall before their existing 1.2–1.4 size.
  // Normalize the measured seated asset once, keeping the same final .85–.99 island height.
  var KITTEN_HEIGHT = .708, AMBIENT_HEIGHT = .9;

  function displayMaterial(material) {
    // The legacy island renders directly with LinearEncoding. glTF lighting is linear too,
    // so its final pixels need an sRGB conversion to retain the atlas's intended coat colours.
    // Scope this to imported cat materials; changing the renderer would recolour the island.
    material.onBeforeCompile = function (shader, renderer) {
      if (renderer.outputEncoding === T.LinearEncoding) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <encodings_fragment>', 'gl_FragColor = LinearTosRGB( gl_FragColor );');
      }
    };
    material.customProgramCacheKey = function () { return 'garden-cat-display-v1'; };
  }

  function load(kind) {
    if (cache[kind]) return cache[kind];
    cache[kind] = new Promise(function (resolve) {
      if (!T || !T.GLTFLoader) { resolve(null); return; }
      function failed() { resolve(null); }
      try {
        if (!loader) {
          loader = new T.GLTFLoader();
          // The official decoder is bundled with this page, including its WASM.
          // Decode/load failures still leave the original procedural cat visible.
          if (window.MeshoptDecoder) loader.setMeshoptDecoder(window.MeshoptDecoder);
        }
        loader.load((window.__catGLB && window.__catGLB[kind]) || (window.__assetUrl ? window.__assetUrl('cats/' + kind + '-cat.glb') : './cats/' + kind + '-cat.glb'), function (gltf) {
          try {
            var scene = gltf.scene, box = new T.Box3().makeEmpty();
            if (window.GardenCatGeometry) window.GardenCatGeometry.prepare(scene);
            var radius = 0, point = new T.Vector3(), stride = 0, walkRadius = 0;
            var walk = T.AnimationClip.findByName(gltf.animations || [], 'Walk');
            scene.updateMatrixWorld(true);
            // Measure the actual tail/paw outline, not an overly large rectangle around it.
            scene.traverse(function (node) {
              if (node.userData.catWalkStride > 0) stride = Number(node.userData.catWalkStride);
              if (node.userData.catWalkRadius > 0) walkRadius = Number(node.userData.catWalkRadius);
              if (!node.isMesh) return;
              (Array.isArray(node.material) ? node.material : [node.material]).forEach(displayMaterial);
              var positions = node.geometry.attributes.position;
              if (positions.normalized) throw new Error('Cat geometry decoder is missing');
              for (var i = 0; i < positions.count; i++) {
                point.fromBufferAttribute(positions, i).applyMatrix4(node.matrixWorld);
                box.expandByPoint(point);
                radius = Math.max(radius, Math.sqrt(point.x * point.x + point.z * point.z));
              }
            });
            // Geometry.boundingBox includes the corrective morph extremes in r128.
            // Normalize the actual seated vertices, including the paws.
            var height = box.max.y - box.min.y;
            if (!(height > 0) || !isFinite(height)) { failed(); return; }
            // A stale/static or incomplete asset must not bring back seated sliding.
            if (!walk || !(walk.duration > 0) || !walk.tracks.length || !(stride > 0) || !isFinite(stride) || !(walkRadius > 0) || !isFinite(walkRadius)) { failed(); return; }
            if (window.GardenCatGeometry) window.GardenCatGeometry.specialize(scene);
            resolve({ scene: scene, height: height, floor: box.min.y, radius: radius, walk: walk, stride: stride, walkRadius: Math.max(radius, walkRadius) });
          } catch (e) { failed(); }
        }, undefined, failed);
      } catch (e) { failed(); }
    });
    return cache[kind];
  }

  function cloneModel(source) {
    var model = source.clone(true), clones = new Map(), sources = new Map(), skeletons = new Map();
    function pair(a, b) {
      clones.set(a, b); sources.set(b, a);
      for (var i = 0; i < a.children.length; i++) pair(a.children[i], b.children[i]);
    }
    pair(source, model);
    model.traverse(function (node) {
      if (!node.isSkinnedMesh) return;
      var original = sources.get(node), skeleton = skeletons.get(original.skeleton);
      if (!skeleton) {
        skeleton = original.skeleton.clone();
        skeleton.bones = original.skeleton.bones.map(function (bone) {
          var copy = clones.get(bone);
          if (!copy) throw new Error('Cat skeleton bone is outside its scene');
          return copy;
        });
        skeletons.set(original.skeleton, skeleton);
      }
      node.bind(skeleton, original.bindMatrix);
      // Three r128 culls a skinned mesh using its seated, undeformed bounds.
      // The handful of island cats must keep their moving paws/tails visible.
      node.frustumCulled = false;
    });
    return { model: model, skeletons: Array.from(skeletons.values()) };
  }

  function createVisual(owner, template, height, animate) {
    var visual = new T.Group(), base = new T.Group(), clone = cloneModel(template.scene), model = clone.model;
    visual.name = 'BlenderCatVisual';
    var scale = height / template.height;
    // Finish all fallible rig/action setup before attaching anything or hiding
    // the original cat, so a malformed asset leaves a complete fallback.
    var mixer = animate ? new T.AnimationMixer(model) : null;
    var action = mixer ? mixer.clipAction(template.walk) : null;
    if (action) action.setLoop(T.LoopRepeat, Infinity);
    base.scale.set(scale, scale, scale); base.position.y = -template.floor * scale;
    base.add(model); visual.add(base); owner.root.add(visual);
    owner.catVisual = visual; owner.catModel = model; owner.catHeight = height;
    owner.catSkeletons = clone.skeletons;
    if (animate) {
      owner.catMixer = mixer; owner.catWalkAction = action;
      owner.catWalkStride = template.stride; owner.catWalkScale = scale;
      owner.catRestRadius = template.radius; owner.catWalkRadius = template.walkRadius;
      owner.catWalkWeight = 0; owner.catWalkActive = false;
      owner.catWalkX = owner.x; owner.catWalkZ = owner.z;
      owner.catStillTime = 0;
      updateFootprint(owner);
    }
    return scale;
  }

  function updateFootprint(k, weight) {
    // The standing tail/paws reach farther than the seated mesh. Feed the
    // exported extent into the existing prop/actor push-out.
    if (weight === undefined) weight = k.catWalkWeight;
    k.catFootprint = (k.catRestRadius + (k.catWalkRadius - k.catRestRadius) * weight) * k.catWalkScale * k.size;
  }

  function stopWalk(k) {
    if (!k.catWalkAction) return;
    // stop() restores the original properties saved by AnimationMixer: the exact
    // approved seated bind pose, rather than an arbitrary frame of the walk clip.
    window.GardenCatMotion.reset(k);
    k.catWalkAction.stop(); k.catWalkActive = false; k.catWalkWeight = 0;
    if (window.GardenCatGeometry) window.GardenCatGeometry.setWalk(k.catModel, false);
    updateFootprint(k);
  }

  function poseWalk(k, dt, t) {
    if (!k.catMixer) return;
    var action = k.catWalkAction;
    var special = k.state === 'hop' || k.state === 'hug' || k.state === 'sleep' || k.state === 'play';
    var moving = k.moving && !special;
    dt = isFinite(dt) ? Math.max(0, Math.min(dt, .1)) : 0;
    var traveled = isFinite(k.catWalkX) && isFinite(k.catWalkZ) ? Math.hypot(k.x - k.catWalkX, k.z - k.catWalkZ) : 0;
    k.catWalkX = k.x; k.catWalkZ = k.z;
    // stepTo can be shortened or completely stopped by the existing push-out.
    // Advance by what the displayed root actually covered, never its requested
    // speed. Brief stalls hold the planted pose; a sustained stop returns to
    // sitting without changing the gameplay state or collision reservation.
    k.catWalkActualSpeed = moving && dt > 0 ? traveled / dt : 0;
    k.catStillTime = moving && !k.catStarting && k.catWalkActualSpeed < .015 ? k.catStillTime + dt : 0;
    if (k.catStillTime > .18) moving = false;
    if (window.GardenCatMotion.step(k, moving, k.catWalkActualSpeed, dt, t)) {
      updateFootprint(k, k.moving && !special ? 1 : 0); return;
    }
    if (moving) {
      if (!k.catWalkActive) {
        if (window.GardenCatGeometry) window.GardenCatGeometry.setWalk(k.catModel, true);
        action.reset();
        action.time = ((k.phase || 0) / (Math.PI * 2) % 1) * action.getClip().duration;
        action.play(); k.catWalkActive = true;
      }
      action.paused = false;
      k.catWalkWeight = 1;
      action.setEffectiveWeight(1);
      // The exported stride includes both alternating steps, in model units.
      var distance = k.catWalkStride * k.catWalkScale * k.size;
      action.setEffectiveTimeScale(k.catWalkActualSpeed * action.getClip().duration / distance);
      k.catMixer.update(dt);
    } else if (k.catWalkActive) {
      stopWalk(k);
    }
    updateFootprint(k, k.moving && !special ? 1 : undefined);
  }

  function attachStage(k) { if (k.catVisual || !COATS[k.kind.id]) return; load(k.kind.id).then(function (template) { if (!template || k.dead || !k.root.parent || k.catVisual) return; try { createVisual(k, template, KITTEN_HEIGHT, true); k.inner.visible = false; } catch (e) { /* keep the procedural actor */ } }); } // __l2Stage
  function attach(k) {
    if (!active || !k || k.dead || k.catVisual || !COATS[k.kind.id]) return;
    var epoch = generation, ticket = (k.catModelTicket || 0) + 1;
    k.catModelTicket = ticket;
    load(k.kind.id).then(function (template) {
      if (!template || !active || epoch !== generation || ticket !== k.catModelTicket || k.dead || !k.root.parent || k.catVisual) return;
      try {
        createVisual(k, template, KITTEN_HEIGHT, true);
        k.inner.visible = false;
      } catch (e) { /* Keep the original, interactive cat if a malformed rig cannot clone. */ }
    });
  }

  function attachAmbient() {
    var cat = ambient;
    if (!active || !cat || cat.catVisual) return;
    var epoch = generation;
    load('orange').then(function (template) {
      if (!template || !active || epoch !== generation || ambient !== cat || !cat.root.parent || cat.catVisual) return;
      try { createVisual(cat, template, AMBIENT_HEIGHT, false); }
      catch (e) { return; }
      // The former decorative cat faced +X; exported models face +Z.
      cat.catVisual.rotation.y = Math.PI / 2;
      cat.body.visible = false; cat.head.visible = false; cat.tail.visible = false;
      cat.root.children.forEach(function (child) {
        if (child.userData.gp && child.userData.gp.kind === 'cat') child.position.y = AMBIENT_HEIGHT * .5;
      });
    });
  }

  window.GardenCatModels = {
    setLevel: function (level, kittens) {
      active = level === 2; generation++;
      if (!active) { kittens.forEach(stopWalk); return; }
      attachAmbient();
      kittens.forEach(attach);
    },
    attach: attach,
    attachStage: attachStage, // __l2Stage
    prepareWalk: function (k, dt) {
      if (!active || !k.catMixer) return;
      // stepTo calls this before its existing push-out. Reserve the complete
      // walking footprint without advancing the action twice.
      updateFootprint(k, 1);
    },
    remove: function (k) {
      // Shared GPU resources belong to the cached template, never to an individual cat.
      k.catModelTicket = (k.catModelTicket || 0) + 1;
      stopWalk(k);
      if (k.catPose) window.GardenCatPose.dispose(k.catPose);
      k.catMotion = null;
      if (k.catMixer) k.catMixer.uncacheRoot(k.catModel);
      k.catMixer = null; k.catWalkAction = null;
      if (k.catSkeletons) k.catSkeletons.forEach(function (skeleton) { skeleton.dispose(); });
      k.catSkeletons = null;
    },
    pose: function (k, t, dt) {
      if (!k.catVisual) return false;
      if (!active) return true;
      poseWalk(k, dt, t);
      var breathe = Math.sin(t * (k.state === 'sleep' ? .9 : 1.5) + k.phase);
      // The Walk clip supplies leg, body and tail motion; retain only the existing
      // breath/crouch and play feedback outside it. Root movement still belongs to kittens.js.
      k.catVisual.scale.y = k.catWalkActive ? 1 : 1 + (k.catMotion ? 0 : breathe * .008) - k.crouch * .025 - k.curl * .015;
      k.catVisual.position.y = 0;
      return true;
    },
    hitPoint: function (k, out) {
      if (!k.catVisual) { k.root.getWorldPosition(out); out.y += .3; return; }
      out.set(0, k.catHeight * .5 * k.catVisual.scale.y + k.catVisual.position.y, 0);
      k.root.localToWorld(out);
    },
    registerAmbient: function (cat) { ambient = cat; attachAmbient(); },
    snowCat: function (kind, root, height, phase) {
      if (!COATS[kind]) return Promise.resolve(null);
      return load(kind).then(function (template) {
        if (!template || !root.parent) return null;
        var owner = { root: root, size: 1, phase: isFinite(phase) ? phase : Math.random() * Math.PI * 2, state: 'walk', moving: false, crouch: 0, curl: 0 };
        try { createVisual(owner, template, height, true); return owner; } catch (e) { return null; }
      });
    },
    snowWalk: window.GardenCatMotion.step,
    poseAmbient: function (cat, t) {
      if (!cat.catVisual) return;
      if (window.GardenCatMotion && window.GardenCatMotion.ambient(cat, t)) { cat.catVisual.scale.y = 1 + cat.k * .012; return; }
      cat.catVisual.scale.y = 1 + Math.sin(t * 1.6) * .008 * (1 - cat.k) + cat.k * .012;
    },
    ambientHead: function (cat, out) {
      if (!cat.catVisual) { cat.head.getWorldPosition(out); return; }
      out.set(0, AMBIENT_HEIGHT * .71 * cat.catVisual.scale.y, 0);
      cat.root.localToWorld(out);
    }
  };
})(window);

