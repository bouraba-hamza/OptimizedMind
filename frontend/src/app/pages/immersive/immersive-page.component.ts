import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from "@angular/core";
import { CommonModule } from "@angular/common";
import { IonCard, IonCardContent, IonCardHeader, IonCardTitle } from "@ionic/angular/standalone";
import * as THREE from "three";
import { Subscription } from "rxjs";
import { StateService } from "../../services/state.service";
import { MachineTwin } from "../../services/models";

@Component({
  selector: "app-immersive-page",
  standalone: true,
  imports: [CommonModule, IonCard, IonCardHeader, IonCardTitle, IonCardContent],
  templateUrl: "./immersive-page.component.html",
  styleUrl: "./immersive-page.component.scss"
})
export class ImmersivePageComponent implements AfterViewInit, OnDestroy {
  @ViewChild("sceneHost", { static: true }) sceneHost!: ElementRef<HTMLDivElement>;

  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private animationId = 0;
  private readonly meshes = new Map<string, THREE.Mesh>();
  private sub?: Subscription;

  constructor(private readonly state: StateService) {}

  ngAfterViewInit(): void {
    this.initScene();
    this.sub = this.state.twins$.subscribe((twins) => this.syncTwins(twins));
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.animationId);
    this.sub?.unsubscribe();
    this.renderer?.dispose();
  }

  private initScene(): void {
    const width = this.sceneHost.nativeElement.clientWidth || 300;
    const height = 320;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#06111e");

    this.camera = new THREE.PerspectiveCamera(65, width / height, 0.1, 1000);
    this.camera.position.set(8, 8, 12);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(width, height);
    this.sceneHost.nativeElement.appendChild(this.renderer.domElement);

    const ambient = new THREE.AmbientLight(0x77aaff, 0.7);
    this.scene.add(ambient);

    const point = new THREE.PointLight(0x27f5dc, 2);
    point.position.set(5, 12, 6);
    this.scene.add(point);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshStandardMaterial({ color: 0x102030, metalness: 0.2, roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const animate = () => {
      this.animationId = requestAnimationFrame(animate);
      this.meshes.forEach((mesh) => {
        mesh.rotation.y += 0.01;
      });
      this.renderer?.render(this.scene as THREE.Scene, this.camera as THREE.Camera);
    };

    animate();
  }

  private syncTwins(twins: MachineTwin[]): void {
    if (!this.scene) return;

    for (const twin of twins) {
      if (!this.meshes.has(twin.$dtId)) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 1.2, 1.2),
          new THREE.MeshStandardMaterial({ color: 0x27f5dc, metalness: 0.7, roughness: 0.3 })
        );
        this.meshes.set(twin.$dtId, mesh);
        this.scene.add(mesh);
      }

      const mesh = this.meshes.get(twin.$dtId)!;
      mesh.position.set(twin.position.x, 0.7, twin.position.z);

      const heat = Math.min(1, twin.temperature / 100);
      const color = new THREE.Color().setHSL((1 - heat) * 0.35, 0.85, 0.5);
      (mesh.material as THREE.MeshStandardMaterial).color = color;
      mesh.scale.y = 0.7 + heat * 1.2;
    }
  }
}
