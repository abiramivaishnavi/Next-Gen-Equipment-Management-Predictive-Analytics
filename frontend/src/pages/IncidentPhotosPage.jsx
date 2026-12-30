import IncidentPhotos from "../components/IncidentPhotos";

/**
 * View-only photo page for Workshop Mechanics and Fleet Managers.
 * It reuses the same IncidentPhotos component as the Site Engineer's Incidents page,
 * but with canUpload={false}, so there is no "Add photo" or "Remove" button.
 * (The server also blocks uploads and removals for these roles.)
 */
function IncidentPhotosPage() {
    return <IncidentPhotos canUpload={false} />;
}

export default IncidentPhotosPage;
