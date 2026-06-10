import * as THREE from 'three';

// 场景配置数据
// 每个场景可配置单独的垂直角度限制（适配不同宽高比的全景图）
const scenes = [
    {
        name: '精工圆盘楼',
        image: 'assets/jingongyuan_lou.png',
        verticalLimit: 30,  // 8500x1200 ≈ 7:1
        hotspots: []
    },
    {
        name: '逸夫楼',
        image: 'assets/yifu_lou.png',
        verticalLimit: 35,  // 8620x1338 ≈ 6.44:1，垂直内容较多
        hotspots: [
            { lon: 90, lat: 0, label: '返回精工圆盘楼', targetScene: 0 }
        ]
    },
    {
        name: '后勤处',
        image: 'assets/houqinchu.png',
        verticalLimit: 40,  // 8632x1584 ≈ 5.45:1，垂直内容最多，可设置更大角度
        hotspots: [
            { lon: -90, lat: 0, label: '回逸夫楼', targetScene: 1 }
        ]
    },
    {
        name: '艺术会堂',
        image: 'assets/art_hall.png',
        verticalLimit: 20,  // 8062x1037 ≈ 7.78:1，更窄的垂直范围，需要更小的垂直角度限制
        hotspots: [
            { lon: 0, lat: -8, label: '去后勤处', targetScene: 2 }
        ]
    },
    {
        name: '三鉴湖',
        image: 'assets/sanjian_lake.png',
        verticalLimit: 30,  // 8500x1200 ≈ 7:1
        hotspots: [
            { lon: 180, lat: 5, label: '回艺术会堂', targetScene: 3 }
        ]
    }
];

// Three.js 对象
let scene, camera, renderer, sphere;

// 相机控制变量
let lon = 0;           // 水平角度（经度/yaw）
let lat = 0;           // 垂直角度（纬度/pitch）
let phi = 0;           // 球面坐标系 phi 角
let theta = 0;         // 球面坐标系 theta 角
let isDragging = false; // 是否正在拖拽
let previousMousePosition = { x: 0, y: 0 }; // 上一帧鼠标位置

// 当前场景索引
let currentSceneIndex = 0;

// 热点容器
let hotspotsContainer;

// 球体参数
const SPHERE_RADIUS = 500;       // 球体半径
const VERTICAL_LIMIT = 30;       // 垂直角度限制（±30度）

// 测试图片URL（用于验证）
const TEST_IMAGE_URL = 'https://picsum.photos/1920/1080';

// 初始化 Three.js 场景
function initScene() {
    // 创建场景
    scene = new THREE.Scene();

    // 创建相机（透视相机）
    camera = new THREE.PerspectiveCamera(
        75,                     // 视场角
        window.innerWidth / window.innerHeight, // 宽高比
        0.1,                    // 近裁剪面
        1000                    // 远裁剪面
    );
    camera.position.set(0, 0, SPHERE_RADIUS * 0.99); // 相机位于球内靠近表面的位置
    camera.lookAt(0, 0, 0);

    // 创建渲染器
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setClearColor(0x000000, 1);
    document.body.appendChild(renderer.domElement);

    // ============ 使用球体几何体（SphereGeometry）- 移除顶部和底部，只保留中间圆柱面 ============
    // 参数说明：SphereGeometry(radius, widthSegments, heightSegments, phiStart, phiLength, thetaStart, thetaLength)
    // thetaStart: 垂直起始角度（从底部算起），Math.PI * 0.15 约等于 27度（裁剪掉底部15%）
    // thetaLength: 垂直扫过角度，Math.PI * 0.7 约等于 126度（只保留中间70%的高度）
    const geometry = new THREE.SphereGeometry(
        SPHERE_RADIUS,    // 半径
        64,               // 水平分段
        32,               // 垂直分段（减少，因为只保留中间部分）
        0,                // phiStart（水平起始角度）
        Math.PI * 2,      // phiLength（水平扫过360度）
        Math.PI * 0.15,   // thetaStart（从底部以上15%开始，裁剪底部）
        Math.PI * 0.7     // thetaLength（只保留中间70%，裁剪顶部和底部）
    );

    // 创建基础材质（纹理贴在球体内壁）
    const material = new THREE.MeshBasicMaterial({
        color: 0x333333,      // 灰色背景，便于识别是否加载成功
        side: THREE.BackSide,  // 渲染内侧
        map: null,
        transparent: true      // 启用透明，便于处理边缘
    });

    // 创建球体网格（实际是圆柱面）
    sphere = new THREE.Mesh(geometry, material);
    scene.add(sphere);
    
    console.log('场景初始化完成，已创建裁剪后的圆柱面（移除了顶部和底部）');
    console.log(`球体半径: ${SPHERE_RADIUS}`);
    console.log('垂直范围: 裁剪了顶部和底部各15%，只保留中间70%的高度');

    // 获取热点容器
    hotspotsContainer = document.getElementById('hotspotsContainer');
}

// 加载纹理并切换场景
function switchScene(index) {
    // 限制索引在有效范围内
    currentSceneIndex = ((index % scenes.length) + scenes.length) % scenes.length;
    
    const currentScene = scenes[currentSceneIndex];
    
    // 更新场景名称显示
    const sceneNameElement = document.getElementById('sceneName');
    if (sceneNameElement) {
        sceneNameElement.textContent = currentScene.name;
    }

    console.log('正在加载场景:', currentScene.name, ', 图片路径:', currentScene.image);

    // 创建纹理加载器
    const textureLoader = new THREE.TextureLoader();
    
    // 加载纹理
    textureLoader.load(
        currentScene.image,
        (texture) => {
            console.log('纹理加载成功:', currentScene.image);
            console.log('纹理尺寸:', texture.image.width + 'x' + texture.image.height);
            
            // 设置纹理映射方式
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.ClampToEdgeWrapping;
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;
            
            sphere.material.map = texture;
            sphere.material.color.setHex(0xffffff);
            sphere.material.needsUpdate = true;
            console.log('材质已更新');
        },
        (xhr) => {
            console.log(`加载进度: ${(xhr.loaded / xhr.total * 100).toFixed(1)}%`);
        },
        (error) => {
            console.error('纹理加载失败:', error);
            console.error('图片路径:', currentScene.image);
            console.error('尝试使用测试图片替代...');
            
            // 使用测试图片
            textureLoader.load(
                TEST_IMAGE_URL,
                (testTexture) => {
                    console.log('测试图片加载成功');
                    testTexture.wrapS = THREE.RepeatWrapping;
                    testTexture.wrapT = THREE.ClampToEdgeWrapping;
                    sphere.material.map = testTexture;
                    sphere.material.color.setHex(0xffffff);
                    sphere.material.needsUpdate = true;
                },
                undefined,
                (testError) => {
                    console.error('测试图片也加载失败:', testError);
                    console.error('请检查网络连接或图片文件路径');
                }
            );
        }
    );

    // 更新热点
    updateHotspots();
}

// 更新热点显示
function updateHotspots() {
    // 清除现有热点
    while (hotspotsContainer.firstChild) {
        hotspotsContainer.removeChild(hotspotsContainer.firstChild);
    }

    const currentScene = scenes[currentSceneIndex];
    
    // 创建热点
    currentScene.hotspots.forEach((hotspot, index) => {
        const hotspotElement = document.createElement('div');
        hotspotElement.className = 'hotspot';
        hotspotElement.dataset.index = index;
        
        // 创建标签
        const tooltip = document.createElement('div');
        tooltip.className = 'hotspot-tooltip';
        tooltip.textContent = hotspot.label;
        hotspotElement.appendChild(tooltip);
        
        // 绑定点击事件
        hotspotElement.addEventListener('click', () => {
            switchScene(hotspot.targetScene);
        });
        
        hotspotsContainer.appendChild(hotspotElement);
    });
}

// 更新热点位置（球体坐标系）
function updateHotspotPositions() {
    const currentScene = scenes[currentSceneIndex];
    
    currentScene.hotspots.forEach((hotspot, index) => {
        const hotspotElement = hotspotsContainer.children[index];
        if (!hotspotElement) return;

        // 将经纬度转换为弧度
        const lonRad = THREE.MathUtils.degToRad(hotspot.lon + lon);
        const latRad = THREE.MathUtils.degToRad(hotspot.lat);

        // 球体坐标计算
        const phi = THREE.MathUtils.degToRad(90 - hotspot.lat);
        const theta = THREE.MathUtils.degToRad(hotspot.lon + lon);

        const x = SPHERE_RADIUS * Math.sin(phi) * Math.cos(theta);
        const y = SPHERE_RADIUS * Math.cos(phi);
        const z = SPHERE_RADIUS * Math.sin(phi) * Math.sin(theta);

        // 创建一个临时向量表示热点位置
        const hotspotVector = new THREE.Vector3(x, y, z);

        // 将3D坐标投影到屏幕坐标
        hotspotVector.project(camera);

        // 转换为屏幕像素坐标
        const xScreen = (hotspotVector.x * 0.5 + 0.5) * window.innerWidth;
        const yScreen = (-hotspotVector.y * 0.5 + 0.5) * window.innerHeight;

        // 更新热点位置
        hotspotElement.style.left = `${xScreen}px`;
        hotspotElement.style.top = `${yScreen}px`;

        // 检查热点是否在相机视野范围内
        const distance = hotspotVector.length();
        if (distance > camera.near && distance < camera.far) {
            hotspotElement.style.display = 'block';
        } else {
            hotspotElement.style.display = 'none';
        }
    });
}

// 更新相机位置和朝向（球体坐标系）
function updateCamera() {
    // ============ 使用当前场景的垂直角度限制（适配不同宽高比的全景图）===========
    const currentScene = scenes[currentSceneIndex];
    const verticalLimit = currentScene.verticalLimit || VERTICAL_LIMIT;
    lat = Math.max(-verticalLimit, Math.min(verticalLimit, lat));
    
    // 将角度转换为弧度
    phi = THREE.MathUtils.degToRad(90 - lat);
    theta = THREE.MathUtils.degToRad(lon);

    // 球体相机位置计算
    camera.position.x = SPHERE_RADIUS * Math.sin(phi) * Math.cos(theta);
    camera.position.y = SPHERE_RADIUS * Math.cos(phi);
    camera.position.z = SPHERE_RADIUS * Math.sin(phi) * Math.sin(theta);
    
    camera.lookAt(0, 0, 0);
}

// 动画循环
function animate() {
    requestAnimationFrame(animate);
    
    // 更新相机
    updateCamera();
    
    // 更新热点位置
    updateHotspotPositions();
    
    // 渲染场景
    renderer.render(scene, camera);
}

// 鼠标按下事件处理
function onMouseDown(event) {
    isDragging = true;
    previousMousePosition = {
        x: event.clientX,
        y: event.clientY
    };
}

// 鼠标移动事件处理
function onMouseMove(event) {
    if (!isDragging) return;

    // 计算鼠标移动差值
    const deltaX = event.clientX - previousMousePosition.x;
    const deltaY = event.clientY - previousMousePosition.y;

    // 根据鼠标移动更新角度
    lon += deltaX * 0.5;   // 水平方向控制经度（无限制）
    lat -= deltaY * 0.5;   // 垂直方向控制纬度（会被updateCamera限制在±30度）

    // 更新上一帧鼠标位置
    previousMousePosition = {
        x: event.clientX,
        y: event.clientY
    };
}

// 鼠标释放事件处理
function onMouseUp() {
    isDragging = false;
}

// 触摸开始事件处理
function onTouchStart(event) {
    if (event.touches.length === 1) {
        isDragging = true;
        previousMousePosition = {
            x: event.touches[0].clientX,
            y: event.touches[0].clientY
        };
    }
}

// 触摸移动事件处理
function onTouchMove(event) {
    if (!isDragging || event.touches.length !== 1) return;

    const deltaX = event.touches[0].clientX - previousMousePosition.x;
    const deltaY = event.touches[0].clientY - previousMousePosition.y;

    lon += deltaX * 0.5;
    lat -= deltaY * 0.5;

    previousMousePosition = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY
    };
}

// 触摸结束事件处理
function onTouchEnd() {
    isDragging = false;
}

// 窗口大小变化处理
function onWindowResize() {
    // 更新相机宽高比
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    
    // 更新渲染器尺寸
    renderer.setSize(window.innerWidth, window.innerHeight);
    
    // 重新计算热点位置
    updateHotspotPositions();
}

// 上一个场景
function prevScene() {
    switchScene(currentSceneIndex - 1);
}

// 下一个场景
function nextScene() {
    switchScene(currentSceneIndex + 1);
}

// 初始化事件监听
function initEventListeners() {
    // 鼠标事件
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('mouseleave', onMouseUp);

    // 触摸事件
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('touchend', onTouchEnd);

    // 窗口resize事件
    window.addEventListener('resize', onWindowResize);

    // 按钮事件
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    
    if (prevBtn) {
        prevBtn.addEventListener('click', prevScene);
    }
    if (nextBtn) {
        nextBtn.addEventListener('click', nextScene);
    }
}

// 初始化应用
function init() {
    // 初始化 Three.js 场景
    initScene();
    
    // 初始化事件监听
    initEventListeners();
    
    // 加载初始场景
    switchScene(0);
    
    // 启动动画循环
    animate();
}

// DOM加载完成后初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}